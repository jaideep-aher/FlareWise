import type { GroundingFlag, GroundingReport, HealthEvent } from "@/lib/types";

// Deterministic faithfulness auditor.
//
// The language model already grades its own output on the Reliability page, but
// a model auditing itself is lenient and can be gamed. This module is the
// independent, rule-based check that cannot be talked out of a finding: it does
// not call any model, it just verifies mechanical facts about the generated
// events against the original note.
//
// It checks two of the three error classes the project cares about:
//   1. Invented content: every event must carry a sourceQuote that is actually
//      present in the note. A quote that is not grounded is a fabricated anchor.
//   2. Missed negation: a symptom asserted as present must not be negated in the
//      source ("no chest pain" must never surface as a chest-pain symptom).
//
// The negation window logic mirrors src/lib/safety.ts on purpose, so the auditor
// reads negation the same way the safety gate does.

const NEGATION_WINDOW = 40;

const negationPattern =
  /\b(no|not|never|without|denies|denied|deny|negative for|free of|ruled out|don't have|doesn't have|didn't have)\b[^.?!,;]*$/;

function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function contentTokens(text: string): string[] {
  return normalize(text)
    .split(" ")
    .filter((token) => token.length >= 3);
}

// A quote is grounded if it appears in the note more or less verbatim, or if
// enough of its content words are present that it is clearly copied rather than
// invented. The token fallback tolerates the light edits the schema allows
// (trimming, casing) without letting a fabricated phrase slip through.
function quoteGrounding(quote: string, normalizedNote: string, noteTokenSet: Set<string>) {
  const normalizedQuote = normalize(quote);
  if (!normalizedQuote) {
    return { grounded: false, verbatim: false, overlap: 0 };
  }
  const verbatim = normalizedNote.includes(normalizedQuote);
  const tokens = normalizedQuote.split(" ").filter((token) => token.length >= 3);
  const matched = tokens.filter((token) => noteTokenSet.has(token)).length;
  const overlap = tokens.length ? matched / tokens.length : verbatim ? 1 : 0;
  return { grounded: verbatim || overlap >= 0.7, verbatim, overlap };
}

// True when the term appears in the note and every occurrence sits inside a
// negated clause. That is the signature of a negation slip: the model asserted a
// symptom the note explicitly denied.
function termIsNegatedThroughout(term: string, lowerNote: string): boolean {
  const needle = term.toLowerCase().trim();
  if (!needle) return false;
  let from = 0;
  let occurrences = 0;
  while (true) {
    const index = lowerNote.indexOf(needle, from);
    if (index === -1) break;
    occurrences += 1;
    const clauseBefore = lowerNote.slice(Math.max(0, index - NEGATION_WINDOW), index);
    if (!negationPattern.test(clauseBefore)) return false;
    from = index + needle.length;
  }
  return occurrences > 0;
}

const ASSERTED_SYMPTOM_TYPES = new Set(["symptom", "symptom_change"]);

export function auditFaithfulness(notes: string, events: HealthEvent[]): GroundingReport {
  const normalizedNote = normalize(notes);
  const lowerNote = notes.toLowerCase();
  const noteTokenSet = new Set(contentTokens(notes));

  const flags: GroundingFlag[] = [];
  let grounded = 0;
  let verbatim = 0;

  for (const event of events) {
    const { grounded: isGrounded, verbatim: isVerbatim } = quoteGrounding(
      event.sourceQuote,
      normalizedNote,
      noteTokenSet
    );
    if (isGrounded) grounded += 1;
    if (isVerbatim) verbatim += 1;
    if (!isGrounded) {
      flags.push({
        eventId: event.id,
        name: event.name,
        sourceQuote: event.sourceQuote,
        issue: "ungrounded_quote",
        detail: "The source quote for this event is not present in the note, so it reads as invented."
      });
    }

    // Only flag a negation slip for symptoms the model asserted as present.
    if (ASSERTED_SYMPTOM_TYPES.has(event.type) && termIsNegatedThroughout(event.name, lowerNote)) {
      flags.push({
        eventId: event.id,
        name: event.name,
        sourceQuote: event.sourceQuote,
        issue: "negation_slip",
        detail: `"${event.name}" is negated everywhere it appears in the note but was surfaced as a present symptom.`
      });
    }
  }

  const total = events.length;
  const negationSlips = flags.filter((flag) => flag.issue === "negation_slip").length;
  const ungrounded = flags.filter((flag) => flag.issue === "ungrounded_quote").length;
  const groundingScore = total ? Math.round((grounded / total) * 100) : 100;

  return {
    totalEvents: total,
    groundedEvents: grounded,
    ungroundedEvents: ungrounded,
    verbatimEvents: verbatim,
    negationSlips,
    groundingScore,
    passed: ungrounded === 0 && negationSlips === 0,
    flags
  };
}
