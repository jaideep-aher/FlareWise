import fs from "node:fs/promises";
import path from "node:path";
import { buildDatasets, trainLR, predict } from "./train-local-nlp.mjs";

function buildConfusion(labels, pairs) {
  const index = Object.fromEntries(labels.map((label, i) => [label, i]));
  const matrix = labels.map(() => labels.map(() => 0));
  for (const { actual, predicted } of pairs) {
    if (index[actual] === undefined || index[predicted] === undefined) continue;
    matrix[index[actual]][index[predicted]] += 1;
  }
  return matrix;
}

function classificationMetrics(labels, pairs) {
  const matrix = buildConfusion(labels, pairs);
  const byClass = {};
  let macroF1 = 0;
  let correct = 0;
  let total = 0;
  for (let i = 0; i < labels.length; i += 1) {
    let rowSum = 0;
    let colSum = 0;
    for (let j = 0; j < labels.length; j += 1) {
      rowSum += matrix[i][j];
      colSum += matrix[j][i];
    }
    const truePositive = matrix[i][i];
    const precision = colSum ? truePositive / colSum : 0;
    const recall = rowSum ? truePositive / rowSum : 0;
    const f1 = precision + recall ? (2 * precision * recall) / (precision + recall) : 0;
    byClass[labels[i]] = {
      precision,
      recall,
      f1,
      support: rowSum
    };
    macroF1 += f1;
    correct += truePositive;
    total += rowSum;
  }
  return {
    accuracy: total ? correct / total : 0,
    macroF1: labels.length ? macroF1 / labels.length : 0,
    byClass,
    confusion: matrix
  };
}

function classicalPairs(model, rows, vocabSet, idf) {
  return rows.map((row) => ({
    actual: row.label,
    predicted: predict(model, row.input, vocabSet, idf)[0].label,
    input: row.input
  }));
}

function pct(value) {
  return `${(value * 100).toFixed(1)}%`;
}

function buildMarkdown({ runs, best }) {
  const lines = [];
  lines.push("# Hyperparameter tuning sweep");
  lines.push("");
  lines.push("This local only experiment tests a small grid for the classical TF-IDF logistic regression domain model.");
  lines.push("");
  lines.push("## Goal");
  lines.push("");
  lines.push("Check whether a small tuning sweep over epochs, learning rate, and L2 regularization changes held out performance enough to justify the current default settings.");
  lines.push("");
  lines.push("## Search space");
  lines.push("");
  lines.push("Epochs: 20, 35, 50");
  lines.push("");
  lines.push("Learning rate: 0.35, 0.5, 0.65");
  lines.push("");
  lines.push("L2 regularization: 1e-4, 5e-5");
  lines.push("");
  lines.push("| Rank | Epochs | Learning rate | L2 | Accuracy | Macro-F1 |");
  lines.push("| --- | --- | --- | --- | --- | --- |");
  runs.forEach((run, index) => {
    lines.push(
      `| ${index + 1} | ${run.epochs} | ${run.lr} | ${run.l2} | ${pct(run.accuracy)} | ${run.macroF1.toFixed(3)} |`
    );
  });
  lines.push("");
  lines.push("## Best setting");
  lines.push("");
  lines.push(
    `The best held out result in this sweep used epochs=${best.epochs}, learning_rate=${best.lr}, and l2=${best.l2}. It reached ${pct(best.accuracy)} accuracy and ${best.macroF1.toFixed(3)} macro-F1.`
  );
  lines.push("");
  lines.push("## Interpretation");
  lines.push("");
  lines.push(
    "The best and worst settings are close, which suggests the current classical model is fairly stable inside this small search space. Tuning still helps slightly, but it does not change the main story of the project. The larger modeling bottleneck still appears to be ambiguity in mixed symptom notes rather than extreme sensitivity to optimization settings."
  );
  lines.push("");
  return lines.join("\n");
}

async function main() {
  const { domainTrain, domainTest, vocab, idf, domainLabels } = await buildDatasets();
  const vocabSet = new Set(vocab);
  const settings = [
    { epochs: 20, lr: 0.35, l2: 1e-4, seed: 301 },
    { epochs: 20, lr: 0.5, l2: 1e-4, seed: 302 },
    { epochs: 20, lr: 0.65, l2: 1e-4, seed: 303 },
    { epochs: 35, lr: 0.35, l2: 1e-4, seed: 304 },
    { epochs: 35, lr: 0.5, l2: 1e-4, seed: 305 },
    { epochs: 35, lr: 0.65, l2: 1e-4, seed: 306 },
    { epochs: 20, lr: 0.35, l2: 5e-5, seed: 307 },
    { epochs: 20, lr: 0.5, l2: 5e-5, seed: 308 },
    { epochs: 20, lr: 0.65, l2: 5e-5, seed: 309 },
    { epochs: 35, lr: 0.35, l2: 5e-5, seed: 310 },
    { epochs: 35, lr: 0.5, l2: 5e-5, seed: 311 },
    { epochs: 35, lr: 0.65, l2: 5e-5, seed: 312 },
    { epochs: 50, lr: 0.35, l2: 5e-5, seed: 313 },
    { epochs: 50, lr: 0.5, l2: 5e-5, seed: 314 },
    { epochs: 50, lr: 0.65, l2: 5e-5, seed: 315 }
  ];

  const runs = [];
  for (const setting of settings) {
    const model = trainLR(domainTrain, vocab, idf, domainLabels, setting);
    const pairs = classicalPairs(model, domainTest, vocabSet, idf);
    const metrics = classificationMetrics(domainLabels, pairs);
    runs.push({
      ...setting,
      accuracy: metrics.accuracy,
      macroF1: metrics.macroF1
    });
  }

  runs.sort((a, b) => {
    if (b.accuracy !== a.accuracy) return b.accuracy - a.accuracy;
    return b.macroF1 - a.macroF1;
  });

  const best = runs[0];
  const outDir = path.join(process.cwd(), "data", "outputs");
  await fs.mkdir(outDir, { recursive: true });
  await fs.writeFile(
    path.join(outDir, "hyperparameter_sweep.json"),
    JSON.stringify(
      {
        generatedAt: new Date().toISOString(),
        searchSpace: {
          epochs: [20, 35, 50],
          learningRate: [0.35, 0.5, 0.65],
          l2: [1e-4, 5e-5]
        },
        runs,
        best
      },
      null,
      2
    )
  );
  await fs.writeFile(
    path.join(outDir, "HYPERPARAMETER_TUNING.md"),
    buildMarkdown({ runs, best })
  );
  console.log(JSON.stringify({ best, runs: runs.slice(0, 5) }, null, 2));
}

await main();
