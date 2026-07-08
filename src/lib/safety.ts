import type { SafetyFlag } from "@/lib/types";

const emergencyTerms = [
  "severe chest pain",
  "crushing chest pain",
  "stroke",
  "face drooping",
  "can't breathe",
  "cannot breathe",
  "suicidal",
  "suicide",
  "anaphylaxis",
  "throat closing",
  // Patients rarely write the clinical phrase exactly. The safety-gate
  // evaluation (scripts/evaluate-safety.ts) caught "throat is closing up" being
  // missed, so the natural-language variant is matched explicitly.
  "throat is closing",
  "fainted",
  "passed out"
];

const urgentTerms = [
  "chest pain",
  "shortness of breath",
  "blood in stool",
  // Same finding: "blood in my stool" was missed by the exact phrase, so the
  // common possessive variants are matched too.
  "blood in my stool",
  "blood in the stool",
  "worst headache",
  "high fever",
  "vision loss",
  "new weakness",
  "confusion"
];

const highSeverityPattern =
  /\b(?:[8-9]|10)\s*(?:\/|out of)\s*10\b|\b(?:severe|very bad|intense|unbearable|excruciating)\b/i;

const negationPattern =
  /\b(no|not|never|without|denies|denied|deny|negative for|free of|ruled out|don't have|doesn't have|didn't have)\b[^.?!,;]*$/;

function hasUnnegatedMention(lower: string, term: string): boolean {
  let from = 0;

  while (true) {
    const index = lower.indexOf(term, from);
    if (index === -1) return false;
    const clauseBefore = lower.slice(Math.max(0, index - 40), index);
    if (!negationPattern.test(clauseBefore)) return true;

    from = index + term.length;
  }
}

export function detectSafetyFlags(input: string): SafetyFlag[] {
  const lower = input.toLowerCase();
  const flags: SafetyFlag[] = [];

  for (const term of emergencyTerms) {
    if (hasUnnegatedMention(lower, term)) {
      flags.push({
        level: "emergency",
        term,
        message:
          "Emergency language detected. If this reflects current symptoms, contact emergency services or a qualified clinician now."
      });
    }
  }

  for (const term of urgentTerms) {
    if (hasUnnegatedMention(lower, term)) {
      flags.push({
        level: "urgent_warning",
        term,
        message:
          "Urgent risk language detected. This app cannot assess severity, so discuss this with a qualified clinician promptly."
      });
    }
  }

  if (highSeverityPattern.test(input)) {
    flags.push({
      level: "doctor_discussion",
      term: "high symptom severity",
      message:
        "High symptom severity was mentioned. This app cannot assess urgency, so discuss this with a qualified clinician."
    });
  }

  if (flags.length === 0) {
    flags.push({
      level: "routine",
      term: "routine tracking",
      message:
        "No urgent trigger terms were detected by the rule based safety check."
    });
  }

  return flags;
}
