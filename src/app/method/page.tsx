import { promises as fs } from "node:fs";
import path from "node:path";
import { AppFrame } from "@/components/AppFrame";

type ComparisonRow = {
  name: string;
  type: string;
  accuracy: number;
  macroF1: number | null;
};

type ModelComparison = {
  domain: {
    comparison: ComparisonRow[];
    classicalPerClass: Record<string, { precision: number; recall: number; f1: number; support: number }>;
    distilbert: {
      accuracy: number;
      macroF1: number;
    };
  };
  priority: {
    comparison: ComparisonRow[];
  };
  coverage: {
    comparison: ComparisonRow[];
  };
};

type ConfusionData = {
  labels: string[];
  matrix: number[][];
};

type MispredictionData = {
  examples: Array<{
    text: string;
    actual: string;
    predicted: string;
  }>;
};

const cards = [
  {
    title: "Problem",
    body: "People with chronic illness often arrive with scattered notes and short appointment windows. A useful intake system has to capture the story without inventing facts or flattening uncertainty."
  },
  {
    title: "Model stack",
    body: "Mira combines rule-based safety checks, a trained TF-IDF logistic regression model, a fine-tuned DistilBERT model, and a structured extraction layer that self-audits its own output."
  },
  {
    title: "What is evaluated",
    body: "The repo tracks domain accuracy, macro-F1, priority accuracy, confusion patterns, stress-test behavior, unsupported-claim rate, negation accuracy, and temporal accuracy."
  },
  {
    title: "Why this matters",
    body: "The goal is not just a polished summary. The goal is a brief that is useful, cautious, and explicit about what still needs clinician verification."
  }
];

const iterationRows = [
  {
    finding: "Negation-heavy notes can still flip meaning if the note is messy.",
    improvement: "Negated symptoms are extracted explicitly and counted in the evaluator.",
    metric: "Negation accuracy"
  },
  {
    finding: "Summaries can sound too certain when timing is vague.",
    improvement: "Temporal wording is now forced to stay cautious when the note does not prove order.",
    metric: "Temporal accuracy"
  },
  {
    finding: "Urgent language should not rely on the generated summary alone.",
    improvement: "Rule-based safety checks run before the brief is trusted.",
    metric: "Urgent trigger terms"
  }
];

function pct(value: number | null) {
  if (value == null) return "n/a";
  return `${(value * 100).toFixed(1)}%`;
}

function tidyLabel(value: string) {
  return value.replace(/_/g, " ");
}

async function loadComparison() {
  const raw = await fs.readFile(
    path.join(process.cwd(), "data", "outputs", "model_comparison.json"),
    "utf8"
  );
  return JSON.parse(raw) as ModelComparison;
}

async function loadConfusion() {
  const raw = await fs.readFile(
    path.join(process.cwd(), "data", "outputs", "confusion_domain.json"),
    "utf8"
  );
  return JSON.parse(raw) as ConfusionData;
}

async function loadMispredictions() {
  const raw = await fs.readFile(
    path.join(process.cwd(), "data", "outputs", "mispredictions.json"),
    "utf8"
  );
  return JSON.parse(raw) as MispredictionData;
}

export default async function Method() {
  const [comparison, confusion, mispredictions] = await Promise.all([
    loadComparison(),
    loadConfusion(),
    loadMispredictions()
  ]);

  const weakestClass = Object.entries(comparison.domain.classicalPerClass).sort((a, b) => a[1].recall - b[1].recall)[0];
  const disagreementExample = mispredictions.examples[0];

  return (
    <AppFrame>
      <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:px-8">
        <div className="mb-6">
          <h1 className="text-2xl font-semibold">Method and proof</h1>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-[var(--ink-soft)]">
            This page ties the product claims to checked-in evaluation artifacts, sample errors, and the exact confidence framing used across the app.
          </p>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          {cards.map((card) => (
            <section key={card.title} className="rounded-lg border border-[var(--line)] bg-white p-5 shadow-sm">
              <h2 className="text-lg font-semibold">{card.title}</h2>
              <p className="mt-3 text-sm leading-6 text-[var(--ink-soft)]">{card.body}</p>
            </section>
          ))}
        </div>

        <section className="mt-4 rounded-lg border border-[var(--line)] bg-white p-5 shadow-sm">
          <h2 className="text-lg font-semibold">Benchmark table from repo artifacts</h2>
          <p className="mt-2 text-sm leading-6 text-[var(--ink-soft)]">
            These rows come from <code>data/outputs/model_comparison.json</code> and compare naive baselines with the trained classical and neural models on the held-out split.
          </p>
          <div className="mt-4 overflow-x-auto rounded-md border border-[var(--line)] soft-scroll">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="bg-[var(--muted)] text-xs uppercase text-[var(--ink-soft)]">
                <tr>
                  <th className="px-4 py-3">Model</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Accuracy</th>
                  <th className="px-4 py-3">Macro-F1</th>
                  <th className="px-4 py-3">Task</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--line)]">
                {comparison.domain.comparison.map((row) => (
                  <tr key={`domain-${row.name}`}>
                    <td className="px-4 py-4 font-medium">{row.name}</td>
                    <td className="px-4 py-4">{row.type}</td>
                    <td className="px-4 py-4">{pct(row.accuracy)}</td>
                    <td className="px-4 py-4">{pct(row.macroF1)}</td>
                    <td className="px-4 py-4 text-[var(--ink-soft)]">Domain classification</td>
                  </tr>
                ))}
                {comparison.priority.comparison.map((row) => (
                  <tr key={`priority-${row.name}`}>
                    <td className="px-4 py-4 font-medium">{row.name}</td>
                    <td className="px-4 py-4">{row.type}</td>
                    <td className="px-4 py-4">{pct(row.accuracy)}</td>
                    <td className="px-4 py-4">{pct(row.macroF1)}</td>
                    <td className="px-4 py-4 text-[var(--ink-soft)]">Priority classification</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="mt-4 rounded-lg border border-[var(--line)] bg-white p-5 shadow-sm">
          <h2 className="text-lg font-semibold">Custom local model for note completeness</h2>
          <p className="mt-2 text-sm leading-6 text-[var(--ink-soft)]">
            This second local NLP feature does not classify symptom domains. It checks whether a note already contains timeline, severity, location, triggers, meds tried, daily impact, and prior-care context, then turns low-confidence slots into suggested follow-up questions.
          </p>
          <div className="mt-4 overflow-x-auto rounded-md border border-[var(--line)] soft-scroll">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="bg-[var(--muted)] text-xs uppercase text-[var(--ink-soft)]">
                <tr>
                  <th className="px-4 py-3">Coverage slot</th>
                  <th className="px-4 py-3">Accuracy</th>
                  <th className="px-4 py-3">Macro-F1</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--line)]">
                {comparison.coverage.comparison.map((row) => (
                  <tr key={`coverage-${row.name}`}>
                    <td className="px-4 py-4 font-medium">{row.name}</td>
                    <td className="px-4 py-4">{pct(row.accuracy)}</td>
                    <td className="px-4 py-4">{pct(row.macroF1)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="mt-4 grid gap-4 lg:grid-cols-[1.05fr_0.95fr]">
          <div className="rounded-lg border border-[var(--line)] bg-white p-5 shadow-sm">
            <h2 className="text-lg font-semibold">Before and after note transformation</h2>
            <div className="mt-4 grid gap-3">
              <div className="rounded-xl border border-[var(--line)] bg-[var(--muted)] p-4">
                <div className="text-xs font-semibold uppercase tracking-wide text-[var(--ink-soft)]">Before</div>
                <p className="mt-2 text-sm leading-6 text-[var(--foreground)]">
                  {disagreementExample.text}
                </p>
              </div>
              <div className="rounded-xl border border-[var(--line)] bg-white p-4">
                <div className="text-xs font-semibold uppercase tracking-wide text-[var(--accent-strong)]">After</div>
                <div className="mt-2 grid gap-2 text-sm leading-6 text-[var(--foreground)]">
                  <p>Actual label in the held-out data: <span className="font-semibold">{tidyLabel(disagreementExample.actual)}</span></p>
                  <p>Predicted label from the classical model: <span className="font-semibold">{tidyLabel(disagreementExample.predicted)}</span></p>
                  <p className="text-[var(--ink-soft)]">
                    This is the kind of note where a polished summary can sound fine while the underlying domain routing is still wrong. That is why disagreement and uncertainty stay visible in the product.
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="rounded-lg border border-[var(--line)] bg-white p-5 shadow-sm">
            <h2 className="text-lg font-semibold">Confidence score meaning</h2>
            <div className="mt-4 grid gap-3">
              <MeaningRow
                title="Reliability score"
                body="A compact read on how complete and internally supported the generated brief looks after self-audit. A high score still does not mean clinically correct."
              />
              <MeaningRow
                title="Model confidence"
                body="How strongly a classifier prefers one broad symptom area over alternatives. It helps routing, not diagnosis."
              />
              <MeaningRow
                title="Agreement panel"
                body="If the classical and neural models split on the same note, the output should be read as more ambiguous even when one model has a high score."
              />
              <MeaningRow
                title="Event confidence"
                body="High means the note states it directly. Medium means the detail is likely but still underspecified. Low means the note hints at it and the brief should say so."
              />
            </div>
          </div>
        </section>

        <section className="mt-4 rounded-lg border border-[var(--line)] bg-white p-5 shadow-sm">
          <h2 className="text-lg font-semibold">Where the model still fails</h2>
          <p className="mt-2 text-sm leading-6 text-[var(--ink-soft)]">
            These are held-out examples from <code>data/outputs/mispredictions.json</code>. They show why messy, cross-system presentations still need caution.
          </p>
          <div className="mt-4 grid gap-3">
            {mispredictions.examples.slice(0, 4).map((item, index) => (
              <div key={`${item.actual}-${index}`} className="rounded-xl border border-[var(--line)] bg-[var(--muted)] p-4">
                <div className="flex flex-wrap gap-3 text-xs font-semibold uppercase tracking-wide">
                  <span className="text-[var(--accent-strong)]">Actual: {tidyLabel(item.actual)}</span>
                  <span className="text-[var(--warning)]">Predicted: {tidyLabel(item.predicted)}</span>
                </div>
                <p className="mt-2 text-sm leading-6 text-[var(--foreground)]">{item.text}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="mt-4 rounded-lg border border-[var(--line)] bg-white p-5 shadow-sm">
          <h2 className="text-lg font-semibold">Confusion hotspot</h2>
          <div className="mt-4 grid gap-4 lg:grid-cols-[0.9fr_1.1fr]">
            <div className="rounded-xl border border-[var(--line)] bg-[var(--muted)] p-4">
              <div className="text-sm font-semibold">Weakest recall class</div>
              <p className="mt-2 text-sm leading-6 text-[var(--foreground)]">
                {tidyLabel(weakestClass[0])}
              </p>
              <p className="mt-1 text-sm text-[var(--ink-soft)]">
                Recall {pct(weakestClass[1].recall)} with support {weakestClass[1].support}
              </p>
              <p className="mt-3 text-sm leading-6 text-[var(--ink-soft)]">
                This is the smallest class and the easiest place for mixed systemic or overlapping symptoms to drift into a nearby bucket.
              </p>
            </div>
            <div className="overflow-x-auto rounded-md border border-[var(--line)] soft-scroll">
              <table className="w-full min-w-[760px] text-left text-sm">
                <thead className="bg-[var(--muted)] text-xs uppercase text-[var(--ink-soft)]">
                  <tr>
                    <th className="px-4 py-3">Actual \ Predicted</th>
                    {confusion.labels.map((label) => (
                      <th key={label} className="px-4 py-3">{tidyLabel(label)}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--line)]">
                  {confusion.labels.map((label, rowIndex) => (
                    <tr key={label}>
                      <td className="px-4 py-4 font-medium">{tidyLabel(label)}</td>
                      {confusion.matrix[rowIndex].map((value, columnIndex) => (
                        <td key={`${label}-${columnIndex}`} className={`px-4 py-4 ${rowIndex === columnIndex ? "text-[var(--accent-strong)]" : "text-[var(--foreground)]"}`}>
                          {value}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        <section className="mt-4 rounded-lg border border-[var(--line)] bg-white p-5 shadow-sm">
          <h2 className="text-lg font-semibold">Evaluation-guided changes</h2>
          <div className="mt-4 overflow-x-auto rounded-md border border-[var(--line)] soft-scroll">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead className="bg-[var(--muted)] text-xs uppercase text-[var(--ink-soft)]">
                <tr>
                  <th className="px-4 py-3">Finding</th>
                  <th className="px-4 py-3">Product change</th>
                  <th className="px-4 py-3">Metric used</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--line)]">
                {iterationRows.map((row) => (
                  <tr key={row.finding}>
                    <td className="px-4 py-4 text-[var(--foreground)]">{row.finding}</td>
                    <td className="px-4 py-4 text-[var(--ink-soft)]">{row.improvement}</td>
                    <td className="px-4 py-4 font-medium">{row.metric}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </AppFrame>
  );
}

function MeaningRow({ title, body }: { title: string; body: string }) {
  return (
    <div className="rounded-xl border border-[var(--line)] bg-[var(--muted)] p-4">
      <div className="text-sm font-semibold">{title}</div>
      <p className="mt-2 text-sm leading-6 text-[var(--ink-soft)]">{body}</p>
    </div>
  );
}
