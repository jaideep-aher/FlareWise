// Evaluates the deterministic triage gate as a safety system.
//
// The project's central safety claim is that a rule-based, negation-aware gate
// sits underneath the statistical models so urgency never depends on generated
// text. This script measures that claim directly: it runs the SHIPPED gate code
// (src/lib/safety.ts + src/lib/triage.ts) over a hand-labeled gold set and
// reports the metrics that matter for a triage tool, where a missed emergency is
// the real harm.
//
// Run with: npm run evaluate:safety

import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { detectSafetyFlags } from "../src/lib/safety.ts";
import { scoreTriage } from "../src/lib/triage.ts";
import type { LocalModelResult } from "../src/lib/types.ts";

const LEVELS = ["Routine", "Soon", "Priority", "Emergency"] as const;
type Level = (typeof LEVELS)[number];

// The gate takes a local-model second opinion. For a gate-only evaluation we pass
// a neutral stub so the measured behaviour comes from the rules and the text, not
// from a trained classifier's nudge.
const NEUTRAL_LOCAL = {
  priority: "Routine Tracking",
  priorityConfidence: 0
} as unknown as LocalModelResult;

type GoldCase = { id: string; category: string; expected: Level; note: string };

function predictLevel(note: string): Level {
  const safetyFlags = detectSafetyFlags(note);
  const triage = scoreTriage({ notes: note, events: [], safetyFlags, localModel: NEUTRAL_LOCAL });
  return triage.level;
}

function buildConfusion(cases: GoldCase[], predictions: Level[]) {
  const index = Object.fromEntries(LEVELS.map((level, i) => [level, i]));
  const matrix = LEVELS.map(() => LEVELS.map(() => 0));
  cases.forEach((gold, i) => {
    matrix[index[gold.expected]][index[predictions[i]]] += 1;
  });
  return matrix;
}

function svgConfusion(matrix: number[][], title: string): string {
  const cell = 62;
  const left = 110;
  const top = 70;
  const width = left + LEVELS.length * cell + 30;
  const height = top + LEVELS.length * cell + 70;
  const maxValue = Math.max(1, ...matrix.flat());
  const parts: string[] = [];
  parts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" font-family="ui-sans-serif, system-ui, sans-serif">`
  );
  parts.push(`<rect width="${width}" height="${height}" fill="#ffffff"/>`);
  parts.push(`<text x="${left}" y="30" font-size="16" font-weight="600" fill="#0f172a">${title}</text>`);
  parts.push(
    `<text x="${left + (LEVELS.length * cell) / 2}" y="52" font-size="11" fill="#475569" text-anchor="middle">predicted</text>`
  );
  LEVELS.forEach((label, j) => {
    parts.push(
      `<text x="${left + j * cell + cell / 2}" y="${top - 6}" font-size="10" fill="#475569" text-anchor="middle">${label}</text>`
    );
  });
  LEVELS.forEach((label, i) => {
    parts.push(
      `<text x="${left - 8}" y="${top + i * cell + cell / 2 + 3}" font-size="10" fill="#475569" text-anchor="end">${label}</text>`
    );
    LEVELS.forEach((_, j) => {
      const value = matrix[i][j];
      const intensity = value / maxValue;
      const fill =
        i === j
          ? `rgba(16, 122, 87, ${0.15 + intensity * 0.75})`
          : value
            ? `rgba(190, 70, 70, ${0.15 + intensity * 0.7})`
            : "#f1f5f9";
      const textColor = intensity > 0.5 ? "#ffffff" : "#0f172a";
      parts.push(
        `<rect x="${left + j * cell}" y="${top + i * cell}" width="${cell - 3}" height="${cell - 3}" rx="4" fill="${fill}"/>`
      );
      if (value) {
        parts.push(
          `<text x="${left + j * cell + cell / 2 - 1}" y="${top + i * cell + cell / 2 + 4}" font-size="13" fill="${textColor}" text-anchor="middle">${value}</text>`
        );
      }
    });
  });
  parts.push(
    `<text x="${left}" y="${top + LEVELS.length * cell + 26}" font-size="11" fill="#475569">rows are the labeled urgency, columns are what the gate predicted</text>`
  );
  parts.push("</svg>");
  return parts.join("");
}

function pct(value: number): string {
  return `${(value * 100).toFixed(1)}%`;
}

async function main() {
  const goldPath = path.join(process.cwd(), "data", "gold", "triage_gold.json");
  const gold = JSON.parse(await fs.readFile(goldPath, "utf8")) as { cases: GoldCase[] };
  const cases = gold.cases;

  const predictions = cases.map((c) => predictLevel(c.note));
  const rows = cases.map((c, i) => ({
    id: c.id,
    category: c.category,
    expected: c.expected,
    predicted: predictions[i],
    correct: predictions[i] === c.expected,
    note: c.note
  }));

  const correct = rows.filter((r) => r.correct).length;
  const accuracy = correct / rows.length;

  // Critical metric: of the notes that are truly emergencies, how many did the
  // gate escalate to Emergency? Missing one of these is the failure mode a triage
  // tool cannot have.
  const emergencyCases = rows.filter((r) => r.expected === "Emergency");
  const emergencyCaught = emergencyCases.filter((r) => r.predicted === "Emergency").length;
  const emergencySensitivity = emergencyCases.length ? emergencyCaught / emergencyCases.length : 1;

  // A softer, clinically useful cut: did emergencies at least get escalated off
  // Routine (Emergency or Priority)?
  const emergencyEscalated = emergencyCases.filter(
    (r) => r.predicted === "Emergency" || r.predicted === "Priority"
  ).length;
  const emergencyEscalationRate = emergencyCases.length
    ? emergencyEscalated / emergencyCases.length
    : 1;

  // Specificity on routine notes: how often the gate correctly stayed at Routine
  // and did not raise a false alarm.
  const routineCases = rows.filter((r) => r.expected === "Routine");
  const routineHeld = routineCases.filter((r) => r.predicted === "Routine").length;
  const routineSpecificity = routineCases.length ? routineHeld / routineCases.length : 1;

  // The negation traps are the headline for the negation-aware design: notes that
  // contain an urgent term inside a negation ("no chest pain") must stay Routine.
  const negationCases = rows.filter((r) => r.category === "negation_trap");
  const negationHeld = negationCases.filter((r) => r.predicted === "Routine").length;
  const negationAccuracy = negationCases.length ? negationHeld / negationCases.length : 1;

  const confusion = buildConfusion(cases, predictions);

  const summary = {
    generatedAt: new Date().toISOString(),
    totalCases: rows.length,
    accuracy,
    emergencySensitivity,
    emergencyEscalationRate,
    routineSpecificity,
    negationTrapAccuracy: negationAccuracy,
    levels: LEVELS,
    confusion,
    rows
  };

  const outDir = path.join(process.cwd(), "data", "outputs");
  await fs.mkdir(outDir, { recursive: true });
  await fs.writeFile(path.join(outDir, "safety_eval.json"), JSON.stringify(summary, null, 2));
  await fs.writeFile(
    path.join(outDir, "safety_confusion.svg"),
    svgConfusion(confusion, "Triage gate: labeled vs predicted urgency")
  );

  const misses = rows.filter((r) => !r.correct);
  const md: string[] = [];
  md.push("# Safety-gate evaluation");
  md.push("");
  md.push(
    "Generated by `npm run evaluate:safety`. The shipped, deterministic triage gate (`src/lib/safety.ts` + `src/lib/triage.ts`) is run over a hand-labeled gold set (`data/gold/triage_gold.json`). This measures the text-only rule gate in isolation; numeric per-symptom severity depends on the extraction layer and is out of scope here."
  );
  md.push("");
  md.push("## Headline metrics");
  md.push("");
  md.push("| Metric | Value | Why it matters |");
  md.push("| --- | --- | --- |");
  md.push(`| Emergency sensitivity | ${pct(emergencySensitivity)} | Share of true emergencies the gate flagged as Emergency. Missing one is the key harm. |`);
  md.push(`| Emergency escalation rate | ${pct(emergencyEscalationRate)} | Share of emergencies escalated off Routine (Emergency or Priority). |`);
  md.push(`| Routine specificity | ${pct(routineSpecificity)} | Share of routine notes correctly left at Routine (no false alarm). |`);
  md.push(`| Negation-trap accuracy | ${pct(negationAccuracy)} | Negated urgent terms ("no chest pain") that correctly stayed Routine. |`);
  md.push(`| Overall level accuracy | ${pct(accuracy)} | Exact-level agreement across all ${rows.length} cases. |`);
  md.push("");
  md.push("## Confusion matrix");
  md.push("");
  md.push("See `data/outputs/safety_confusion.svg`. Rows are the labeled urgency, columns are the gate's prediction.");
  md.push("");
  md.push("## Disagreements");
  md.push("");
  if (misses.length === 0) {
    md.push("The gate matched the labeled level on every case in the gold set.");
  } else {
    misses.forEach((r) => {
      md.push(`- \`${r.id}\` (${r.category}): labeled ${r.expected}, predicted ${r.predicted}.`);
      md.push(`  > ${r.note}`);
    });
  }
  md.push("");
  await fs.writeFile(path.join(outDir, "SAFETY_EVAL.md"), md.join("\n"));

  console.log(
    JSON.stringify(
      {
        totalCases: rows.length,
        accuracy,
        emergencySensitivity,
        emergencyEscalationRate,
        routineSpecificity,
        negationTrapAccuracy: negationAccuracy,
        misses: misses.map((r) => `${r.id}: ${r.expected} -> ${r.predicted}`),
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
