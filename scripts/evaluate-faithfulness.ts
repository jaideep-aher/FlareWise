// Evaluates the deterministic faithfulness auditor (src/lib/faithfulness.ts).
//
// The stress-test faithfulness numbers elsewhere in the project are estimated by
// the language model grading itself. This script measures something concrete and
// model-free instead: given a labeled gold set, can the rule-based auditor catch
// a hallucinated event and a negation slip when we inject them, without raising a
// false alarm on a clean extraction?
//
// For each gold note we build two extractions from the labels:
//   - a faithful one (present symptoms + negations, each with a real quote), and
//   - an error-injected one (adds a fabricated event and asserts a negated
//     symptom as present).
// We then run the SHIPPED auditor over both and score its detection.
//
// Run with: npm run evaluate:faithfulness

import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { auditFaithfulness } from "../src/lib/faithfulness.ts";
import type { HealthEvent } from "../src/lib/types.ts";

type Labeled = { name: string; quote: string };
type GoldCase = {
  id: string;
  category: string;
  note: string;
  present: Labeled[];
  negated: Labeled[];
};

// Fabricated phrases whose content words do not appear in any realistic intake
// note, so an event carrying one is genuinely ungrounded.
const HALLUCINATION_QUOTES = [
  "bright purple blotches spreading across both shins",
  "metallic taste with flickering peripheral halos",
  "a buzzing numbness climbing up the spine"
];

function symptomEvent(id: string, item: Labeled): HealthEvent {
  return { id, date: "unknown", type: "symptom", name: item.name, confidence: "high", sourceQuote: item.quote };
}

function negationEvent(id: string, item: Labeled): HealthEvent {
  return { id, date: "unknown", type: "negation", name: item.name, confidence: "high", sourceQuote: item.quote };
}

function faithfulExtraction(gold: GoldCase): HealthEvent[] {
  const events: HealthEvent[] = [];
  gold.present.forEach((item, i) => events.push(symptomEvent(`p${i}`, item)));
  gold.negated.forEach((item, i) => events.push(negationEvent(`n${i}`, item)));
  return events;
}

function corruptedExtraction(gold: GoldCase, index: number): HealthEvent[] {
  const events = faithfulExtraction(gold);
  // Inject a hallucinated symptom with an ungrounded quote.
  events.push({
    id: "hallucinated",
    date: "unknown",
    type: "symptom",
    name: "unexplained skin blotches",
    confidence: "high",
    sourceQuote: HALLUCINATION_QUOTES[index % HALLUCINATION_QUOTES.length]
  });
  // If the note negates a symptom, assert the first one as present: a negation slip.
  if (gold.negated.length > 0) {
    events.push(symptomEvent("slip", gold.negated[0]));
  }
  return events;
}

function svgBars(
  groups: Array<{ label: string; recall: number; specificity: number }>,
  title: string
): string {
  const width = 640;
  const height = 320;
  const left = 60;
  const bottom = height - 60;
  const top = 70;
  const groupWidth = (width - left - 40) / groups.length;
  const parts: string[] = [];
  parts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" font-family="ui-sans-serif, system-ui, sans-serif">`
  );
  parts.push(`<rect width="${width}" height="${height}" fill="#ffffff"/>`);
  parts.push(`<text x="${left}" y="30" font-size="16" font-weight="600" fill="#0f172a">${title}</text>`);
  for (let tick = 0; tick <= 4; tick += 1) {
    const value = tick / 4;
    const y = bottom - value * (bottom - top);
    parts.push(`<line x1="${left}" y1="${y}" x2="${width - 30}" y2="${y}" stroke="#e2e8f0"/>`);
    parts.push(`<text x="${left - 8}" y="${y + 3}" font-size="10" fill="#475569" text-anchor="end">${value.toFixed(2)}</text>`);
  }
  const series = [
    { key: "recall" as const, color: "#107a57", label: "detection recall", offset: 0.12 },
    { key: "specificity" as const, color: "#2563eb", label: "clean-note specificity", offset: 0.52 }
  ];
  groups.forEach((group, gi) => {
    const gx = left + gi * groupWidth;
    parts.push(
      `<text x="${gx + groupWidth / 2}" y="${bottom + 18}" font-size="11" fill="#0f172a" text-anchor="middle">${group.label}</text>`
    );
    series.forEach((s) => {
      const value = group[s.key];
      const barWidth = groupWidth * 0.34;
      const x = gx + groupWidth * s.offset;
      const barHeight = value * (bottom - top);
      parts.push(
        `<rect x="${x}" y="${bottom - barHeight}" width="${barWidth}" height="${barHeight}" rx="3" fill="${s.color}"/>`
      );
      parts.push(
        `<text x="${x + barWidth / 2}" y="${bottom - barHeight - 5}" font-size="10" fill="#0f172a" text-anchor="middle">${value.toFixed(2)}</text>`
      );
    });
  });
  series.forEach((s, i) => {
    parts.push(`<rect x="${width - 220}" y="${top - 30 + i * 18}" width="12" height="12" rx="2" fill="${s.color}"/>`);
    parts.push(`<text x="${width - 204}" y="${top - 20 + i * 18}" font-size="11" fill="#0f172a">${s.label}</text>`);
  });
  parts.push("</svg>");
  return parts.join("");
}

async function main() {
  const goldPath = path.join(process.cwd(), "data", "gold", "faithfulness_gold.json");
  const gold = JSON.parse(await fs.readFile(goldPath, "utf8")) as { cases: GoldCase[] };
  const cases = gold.cases;

  let hallucCorruptTotal = 0;
  let hallucCaught = 0;
  let hallucCleanTotal = 0;
  let hallucFalseAlarm = 0;

  let negCorruptTotal = 0;
  let negCaught = 0;
  let negCleanTotal = 0;
  let negFalseAlarm = 0;

  let cleanScoreSum = 0;
  let corruptScoreSum = 0;

  const perCase = cases.map((gold, i) => {
    const cleanReport = auditFaithfulness(gold.note, faithfulExtraction(gold));
    const corruptReport = auditFaithfulness(gold.note, corruptedExtraction(gold, i));

    cleanScoreSum += cleanReport.groundingScore;
    corruptScoreSum += corruptReport.groundingScore;

    // Hallucination detection: every corrupted note has one injected ungrounded event.
    hallucCorruptTotal += 1;
    if (corruptReport.ungroundedEvents >= 1) hallucCaught += 1;
    hallucCleanTotal += 1;
    if (cleanReport.ungroundedEvents >= 1) hallucFalseAlarm += 1;

    // Negation-slip detection: only defined for notes that actually negate something.
    if (gold.negated.length > 0) {
      negCorruptTotal += 1;
      if (corruptReport.negationSlips >= 1) negCaught += 1;
      negCleanTotal += 1;
      if (cleanReport.negationSlips >= 1) negFalseAlarm += 1;
    }

    return {
      id: gold.id,
      category: gold.category,
      cleanScore: cleanReport.groundingScore,
      cleanFlags: cleanReport.flags.length,
      corruptScore: corruptReport.groundingScore,
      corruptUngrounded: corruptReport.ungroundedEvents,
      corruptNegationSlips: corruptReport.negationSlips
    };
  });

  const hallucRecall = hallucCorruptTotal ? hallucCaught / hallucCorruptTotal : 1;
  const hallucSpecificity = hallucCleanTotal ? 1 - hallucFalseAlarm / hallucCleanTotal : 1;
  const negRecall = negCorruptTotal ? negCaught / negCorruptTotal : 1;
  const negSpecificity = negCleanTotal ? 1 - negFalseAlarm / negCleanTotal : 1;

  const summary = {
    generatedAt: new Date().toISOString(),
    goldCases: cases.length,
    hallucination: {
      recall: hallucRecall,
      specificity: hallucSpecificity,
      caught: hallucCaught,
      corruptTotal: hallucCorruptTotal,
      falseAlarms: hallucFalseAlarm
    },
    negationSlip: {
      recall: negRecall,
      specificity: negSpecificity,
      caught: negCaught,
      corruptTotal: negCorruptTotal,
      falseAlarms: negFalseAlarm
    },
    meanGroundingScore: {
      cleanExtraction: cleanScoreSum / cases.length,
      corruptedExtraction: corruptScoreSum / cases.length
    },
    perCase
  };

  const outDir = path.join(process.cwd(), "data", "outputs");
  await fs.mkdir(outDir, { recursive: true });
  await fs.writeFile(path.join(outDir, "faithfulness_eval.json"), JSON.stringify(summary, null, 2));
  await fs.writeFile(
    path.join(outDir, "faithfulness_detection.svg"),
    svgBars(
      [
        { label: "Hallucination", recall: hallucRecall, specificity: hallucSpecificity },
        { label: "Negation slip", recall: negRecall, specificity: negSpecificity }
      ],
      "Faithfulness auditor: detection vs false alarms"
    )
  );

  const pct = (v: number) => `${(v * 100).toFixed(1)}%`;
  const md: string[] = [];
  md.push("# Faithfulness auditor evaluation");
  md.push("");
  md.push(
    "Generated by `npm run evaluate:faithfulness`. The deterministic auditor (`src/lib/faithfulness.ts`) is validated on a hand-labeled gold set (`data/gold/faithfulness_gold.json`). For each note we build a faithful extraction and an error-injected one, then measure whether the auditor catches the injected hallucination and negation slip without flagging the clean extraction. The same auditor runs live on every analysis in the app."
  );
  md.push("");
  md.push("## Detection metrics");
  md.push("");
  md.push("| Error type | Detection recall | Clean-note specificity |");
  md.push("| --- | --- | --- |");
  md.push(`| Hallucinated event (ungrounded quote) | ${pct(hallucRecall)} | ${pct(hallucSpecificity)} |`);
  md.push(`| Negation slip (negated symptom asserted) | ${pct(negRecall)} | ${pct(negSpecificity)} |`);
  md.push("");
  md.push("## Mean grounding score");
  md.push("");
  md.push(`- Faithful extraction: ${(cleanScoreSum / cases.length).toFixed(1)}/100`);
  md.push(`- Error-injected extraction: ${(corruptScoreSum / cases.length).toFixed(1)}/100`);
  md.push("");
  md.push(
    "A large gap between the two means the auditor separates faithful output from corrupted output. See `data/outputs/faithfulness_detection.svg`."
  );
  md.push("");
  await fs.writeFile(path.join(outDir, "FAITHFULNESS_EVAL.md"), md.join("\n"));

  console.log(
    JSON.stringify(
      {
        goldCases: cases.length,
        hallucinationRecall: hallucRecall,
        hallucinationSpecificity: hallucSpecificity,
        negationSlipRecall: negRecall,
        negationSlipSpecificity: negSpecificity,
        meanCleanScore: cleanScoreSum / cases.length,
        meanCorruptScore: corruptScoreSum / cases.length,
        outputDir: "data/outputs"
      },
      null,
      2
    )
  );
}

const invokedDirectly =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invokedDirectly) await main();
