"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import {
  Activity,
  AlertTriangle,
  ClipboardList,
  Cpu,
  Download,
  FileText,
  RefreshCw,
  ShieldCheck,
  TimerReset,
  User
} from "lucide-react";
import { sampleCaseMap } from "@/lib/demoCases";
import { STORAGE_KEYS } from "@/lib/storage";
import { useSavedAnalysis } from "@/components/useSavedAnalysis";
import type {
  AgreementReport,
  AnalysisResult,
  CareJourneyState,
  Demographics,
  LocalModelResult,
  TransformerResult,
  TriageScore
} from "@/lib/types";

const emptyDemographics: Demographics = {
  name: "",
  age: "",
  sex: "",
  primaryCare: "",
  allergies: "",
  currentMedications: ""
};

const emptyJourney: CareJourneyState = {
  visitDate: "",
  clinicianTakeaways: "",
  medicationChanges: "",
  followUpQuestions: "",
  nextSteps: "",
  watchFors: "",
  reminders: [],
  checkIns: []
};

export function ResultsPage() {
  const { analysis, ready } = useSavedAnalysis();
  const [demographics, setDemographics] = useState<Demographics>(emptyDemographics);
  const [journey, setJourney] = useState<CareJourneyState>(emptyJourney);
  const [sampleTitle, setSampleTitle] = useState("");
  const [modelView, setModelView] = useState<"neural" | "classical">("neural");

  useEffect(() => {
    const savedDemo = window.localStorage.getItem(STORAGE_KEYS.demographics);
    const savedJourney = window.localStorage.getItem(STORAGE_KEYS.careJourney);
    const savedSample = window.localStorage.getItem(STORAGE_KEYS.sampleCase);
    if (savedDemo) {
      try {
        setDemographics({ ...emptyDemographics, ...(JSON.parse(savedDemo) as Demographics) });
      } catch {
      }
    }
    if (savedJourney) {
      try {
        setJourney({ ...emptyJourney, ...(JSON.parse(savedJourney) as CareJourneyState) });
      } catch {
      }
    }
    if (savedSample) {
      setSampleTitle(sampleCaseMap[savedSample]?.title ?? "");
    }
  }, []);

  const hasDemographics = Object.values(demographics).some((value) => value.trim());

  const patientSummary = useMemo(() => {
    if (!analysis) return "";
    const triage = analysis.triage ?? fallbackTriage(analysis.safetyFlags);
    const firstConcern = analysis.doctorBrief.mainConcerns[0] ?? "Your main concern was captured for the visit.";
    const firstGap = analysis.missingInformation[0];
    const urgencyLine =
      triage.urgencyLevel >= 4
        ? "This should be treated as urgent rather than routine."
        : triage.urgencyLevel >= 3
          ? "This looks worth discussing soon with a clinician."
          : "This looks appropriate for planned follow-up unless new warning signs appear.";
    const gapLine = firstGap ? `The main missing detail is: ${firstGap}.` : "The story is fairly complete, but more detail still helps.";
    return `${firstConcern}. ${urgencyLine} ${gapLine}`;
  }, [analysis]);

  function clearLocalData() {
    Object.values(STORAGE_KEYS).forEach((key) => window.localStorage.removeItem(key));
    window.location.assign("/workspace");
  }

  function printBrief() {
    if (!analysis) return;
    const triage = analysis.triage ?? fallbackTriage(analysis.safetyFlags);
    const win = window.open("", "_blank", "width=900,height=1200");
    if (!win) return;
    const sections = [
      ["Patient", hasDemographics ? formatPatientLine(demographics) : "Not provided"],
      ["Priority", `${triage.level} (${triage.score}/100)`],
      ["Timeframe", triage.timeframe],
      ["Action", triage.action],
      ["Main concerns", analysis.doctorBrief.mainConcerns.join("<br />") || "None listed"],
      ["Medication changes", analysis.doctorBrief.medicationChanges.join("<br />") || "None listed"],
      ["Questions to ask", analysis.doctorBrief.questions.join("<br />") || "None listed"],
      ["Missing information", analysis.missingInformation.join("<br />") || "None listed"]
    ];
    win.document.write(`
      <html>
        <head>
          <title>Mira Brief</title>
          <style>
            body { font-family: Arial, sans-serif; margin: 32px; color: #1f2d29; }
            h1 { margin-bottom: 8px; }
            h2 { margin: 20px 0 6px; font-size: 16px; }
            p { line-height: 1.5; margin: 0; }
            .card { border: 1px solid #d7e3de; border-radius: 12px; padding: 16px; margin-bottom: 12px; }
            .meta { color: #5f7269; font-size: 13px; margin-bottom: 20px; }
          </style>
        </head>
        <body>
          <h1>Mira one-page visit brief</h1>
          <p class="meta">Prepared for visit support only. Not a diagnosis.</p>
          ${sections
            .map(
              ([title, value]) =>
                `<div class="card"><h2>${title}</h2><p>${value || "Not provided"}</p></div>`
            )
            .join("")}
        </body>
      </html>
    `);
    win.document.close();
    win.focus();
    win.print();
  }

  if (!analysis) {
    return (
      <div className="mx-auto flex min-h-[calc(100vh-89px)] max-w-3xl flex-col items-center justify-center px-4 py-8 text-center sm:px-6 lg:px-8">
        <h1 className="text-3xl font-semibold">No results yet</h1>
        <p className="mt-3 text-sm leading-6 text-[var(--ink-soft)]">
          {ready ? "Use the intake page or open a sample case to generate a brief." : "Loading results."}
        </p>
        <Link
          href="/workspace"
          className="mt-6 inline-flex h-11 items-center justify-center rounded-md bg-[var(--accent)] px-5 text-sm font-semibold text-white"
        >
          Go to Intake
        </Link>
      </div>
    );
  }

  const visibleSafetyFlags = analysis.safetyFlags.filter((flag) => flag.level !== "routine");
  const localModel = analysis.localModel;
  const triage = analysis.triage ?? fallbackTriage(analysis.safetyFlags);
  const agreement = analysis.agreement;
  const transformer = analysis.transformer;
  const palette = urgencyPalette(triage.urgencyLevel);

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-6 flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
        <div>
          <p className="text-sm font-medium text-[var(--accent-strong)]">Results</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-normal">Visit brief and follow-up plan</h1>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-[var(--ink-soft)]">
            Review the clinician handoff first, then the patient summary, confidence notes, and the after-visit loop.
          </p>
          {sampleTitle ? (
            <p className="mt-2 text-xs font-semibold uppercase tracking-wide text-[var(--accent-strong)]">
              Loaded sample: {sampleTitle}
            </p>
          ) : null}
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <button
            type="button"
            onClick={printBrief}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-md border border-[var(--line)] bg-white px-4 text-sm font-semibold transition hover:border-[var(--accent)]"
          >
            <Download size={17} />
            Print One-Page Brief
          </button>
          <button
            type="button"
            onClick={clearLocalData}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-md border border-[var(--line)] bg-white px-4 text-sm font-semibold transition hover:border-[var(--danger)] hover:text-[var(--danger)]"
          >
            <TimerReset size={17} />
            Clear Local Data
          </button>
          <Link
            href="/workspace"
            className="inline-flex h-11 items-center justify-center rounded-md bg-[var(--accent)] px-4 text-sm font-semibold text-white transition hover:bg-[var(--accent-strong)]"
          >
            New Intake
          </Link>
        </div>
      </div>

      {triage.urgencyLevel >= 4 ? (
        <section className="mb-5 rounded-lg border border-red-300 bg-red-50 p-5 text-red-950 shadow-sm">
          <div className="flex items-start gap-3">
            <AlertTriangle size={18} className="mt-0.5 shrink-0 text-red-700" />
            <div>
              <div className="text-sm font-semibold">Urgent care banner</div>
              <p className="mt-1 text-sm leading-6">
                This intake contains warning features. Use urgent or emergency evaluation instead of waiting for a routine appointment if symptoms are active or worsening.
              </p>
            </div>
          </div>
        </section>
      ) : null}

      {hasDemographics ? (
        <section className="mb-5 rounded-lg border border-[var(--line)] bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--accent-soft)] text-[var(--accent-strong)]">
                <User size={18} />
              </div>
              <div>
                <div className="text-base font-semibold">{demographics.name || "Patient"}</div>
                <div className="text-xs text-[var(--ink-soft)]">
                  {[demographics.age && `Age ${demographics.age}`, demographics.sex].filter(Boolean).join(" | ") || "Demographics on file"}
                </div>
              </div>
            </div>
            {demographics.primaryCare ? <DemoChip label="Primary care" value={demographics.primaryCare} /> : null}
            {demographics.allergies ? <DemoChip label="Allergies" value={demographics.allergies} warn /> : null}
            {demographics.currentMedications ? <DemoChip label="Current meds" value={demographics.currentMedications} /> : null}
          </div>
        </section>
      ) : null}

      <section className={`mb-5 rounded-lg border p-5 text-white shadow-sm ${palette.card}`}>
        <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-center">
          <div className="flex items-start gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-md bg-white/15 text-white">
              <Activity size={24} />
            </div>
            <div>
              <div className="text-sm text-white/75">Care priority</div>
              <h2 className="mt-1 text-3xl font-semibold">{triage.level}</h2>
              <p className="mt-2 max-w-2xl text-sm font-medium leading-6 text-white/90">{triage.action}</p>
              <p className="mt-1 max-w-2xl text-sm leading-6 text-white/70">{triage.timeframe}</p>
            </div>
          </div>
          <div className="lg:text-right">
            <div className="flex items-center gap-1.5 lg:justify-end">
              {[1, 2, 3, 4, 5].map((pip) => (
                <span key={pip} className={`h-2.5 w-7 rounded-full ${pip <= triage.urgencyLevel ? "bg-white" : "bg-white/25"}`} />
              ))}
            </div>
            <div className="mt-2 text-sm text-white/80">Urgency {triage.urgencyLevel}/5</div>
            <div className="mt-3 text-5xl font-semibold">
              {triage.score}
              <span className="text-lg text-white/60">/100</span>
            </div>
          </div>
        </div>
        {triage.redFlags.length ? (
          <div className="mt-5 rounded-md bg-black/20 px-4 py-3">
            <div className="text-xs font-semibold uppercase tracking-wide text-white/80">Red-flag rules triggered</div>
            <ul className="mt-2 grid gap-1 text-sm text-white/90 md:grid-cols-2">
              {triage.redFlags.map((flag) => (
                <li key={flag} className="flex items-start gap-2">
                  <AlertTriangle size={15} className="mt-0.5 shrink-0" />
                  <span>{flag}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </section>

      <div className="grid gap-5 lg:grid-cols-[1.15fr_0.85fr]">
        <section className="rounded-lg border border-[var(--line)] bg-white p-5 shadow-sm">
          <div className="flex items-center gap-2">
            <ClipboardList size={18} className="text-[var(--accent-strong)]" />
            <h2 className="text-lg font-semibold">Clinician version</h2>
          </div>
          <p className="mt-3 text-base leading-8 text-[var(--ink-soft)]">{analysis.weeklySummary}</p>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <BriefSection title="Chief concern" items={analysis.doctorBrief.mainConcerns} />
            <BriefSection title="What to ask next" items={analysis.doctorBrief.questions} />
            <BriefSection title="Meds tried or changes" items={analysis.doctorBrief.medicationChanges} />
            <BriefSection title="Missing information" items={analysis.missingInformation} />
          </div>
        </section>

        <section className="grid gap-4">
          <div className="rounded-lg border border-[var(--line)] bg-white p-5 shadow-sm">
            <div className="flex items-center gap-2">
              <User size={18} className="text-[var(--accent-strong)]" />
              <h2 className="text-lg font-semibold">Patient version</h2>
            </div>
            <p className="mt-3 text-sm leading-7 text-[var(--ink-soft)]">{patientSummary}</p>
          </div>

          <div className="rounded-lg border border-[var(--line)] bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-sm font-semibold">Confidence and uncertainty</div>
                <div className="mt-1 text-xs text-[var(--ink-soft)]">How to read the brief without over-trusting it.</div>
              </div>
              <div className="text-right">
                <div className="text-3xl font-semibold text-[var(--foreground)]">
                  {analysis.reliability.score}
                  <span className="text-sm text-[var(--ink-soft)]">/100</span>
                </div>
                <div className="text-[11px] text-[var(--ink-soft)]">{analysis.reliability.issues.length} issue{analysis.reliability.issues.length === 1 ? "" : "s"}</div>
              </div>
            </div>
            <div className="mt-3 grid grid-cols-3 gap-2 text-sm">
              <MiniMetric label="Events" value={analysis.events.length} />
              <MiniMetric label="Issues" value={analysis.reliability.issues.length} />
              <MiniMetric label="Flags" value={visibleSafetyFlags.length} />
            </div>
            <div className="mt-4 grid gap-2">
              <ConfidenceLine label="High confidence" body="Direct symptom facts, strong negations, and repeated details from the note." />
              <ConfidenceLine label="Medium confidence" body="Likely relationships that still need detail such as exact date, dose, or frequency." />
              <ConfidenceLine label="Low confidence" body="Any pattern, trigger, or timeline link that the note hints at but does not fully prove." />
            </div>
          </div>

          <div className={`rounded-lg border p-5 shadow-sm ${visibleSafetyFlags.length ? "border-amber-200 bg-amber-50 text-amber-950" : "border-[var(--line)] bg-white text-[var(--foreground)]"}`}>
            <div className="flex items-start gap-3">
              <AlertTriangle size={18} className={visibleSafetyFlags.length ? "text-amber-700" : "text-[var(--accent)]"} />
              <div>
                <div className="text-sm font-semibold">
                  {visibleSafetyFlags.length ? "Needs clinician discussion" : "No urgent wording detected"}
                </div>
                <p className="mt-1 text-xs leading-5 opacity-75">
                  {visibleSafetyFlags[0]?.message ?? "The rule check did not find urgent trigger terms in the note."}
                </p>
              </div>
            </div>
          </div>
        </section>
      </div>

      {(transformer || localModel) ? (
        <ModelEstimateCard
          transformer={transformer}
          localModel={localModel}
          agreement={agreement}
          view={modelView}
          onView={setModelView}
        />
      ) : null}

      {localModel ? <MultiSystemPatternCard localModel={localModel} /> : null}
      {localModel ? <CoverageGapCard localModel={localModel} /> : null}
      {localModel ? <LocalEvidenceCard localModel={localModel} /> : null}

      <div className="mt-5 grid gap-4 lg:grid-cols-3">
        <ResultLink href="/timeline" icon={<FileText size={19} />} title="Timeline" body="See extracted events, timing, source quotes, and confidence labels." />
        <ResultLink href="/reliability" icon={<ShieldCheck size={19} />} title="Reliability" body="Inspect unsupported claims, missing details, and warning rules." />
        <ResultLink href="/journey" icon={<RefreshCw size={19} />} title="After-visit loop" body="Capture clinician takeaways, medication changes, reminders, and daily check-ins." />
      </div>

      <section className="mt-5 rounded-lg border border-[var(--line)] bg-white p-5 shadow-sm">
        <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-end">
          <div>
            <h2 className="text-lg font-semibold">After-visit and between-visit loop</h2>
            <p className="mt-1 text-sm leading-6 text-[var(--ink-soft)]">
              Turn the brief into a running health memory by capturing what the clinician said and what changed after the visit.
            </p>
          </div>
          <Link
            href="/journey"
            className="inline-flex h-10 items-center justify-center rounded-md bg-[var(--accent)] px-4 text-sm font-semibold text-white"
          >
            Open Journey
          </Link>
        </div>
        <div className="mt-4 grid gap-4 lg:grid-cols-3">
          <JourneyCard title="What the doctor said" body={journey.clinicianTakeaways || "No clinician takeaways stored yet."} />
          <JourneyCard title="Medication changes" body={journey.medicationChanges || "No medication changes stored yet."} />
          <JourneyCard title="Next steps and reminders" body={journey.nextSteps || journey.reminders.join(", ") || "No follow-up plan stored yet."} />
        </div>
      </section>

      <section className="mt-5 rounded-lg border border-[var(--line)] bg-white p-5 shadow-sm">
        <h2 className="text-lg font-semibold">Trust and safety</h2>
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          <TrustCard title="Where processing happens" body="Sample cases are fully local. Provider-backed analysis sends the note to the configured server route only when you generate a live brief." />
          <TrustCard title="What is stored" body="Draft answers, demographics, results, and follow-up notes are stored in this browser until you clear them." />
          <TrustCard title="Delete and reset" body="Use Clear Local Data to remove the intake, results, and follow-up memory from this browser." />
          <TrustCard title="Decision boundary" body="This app organizes a story for a visit. It does not diagnose, prescribe, or replace urgent evaluation." />
        </div>
      </section>
    </div>
  );
}

function formatPatientLine(demographics: Demographics) {
  return [
    demographics.name,
    demographics.age && `Age ${demographics.age}`,
    demographics.sex,
    demographics.primaryCare && `Primary care: ${demographics.primaryCare}`
  ]
    .filter(Boolean)
    .join(" | ");
}

function BriefSection({ title, items }: { title: string; items: string[] }) {
  return (
    <div className="rounded-xl border border-[var(--line)] bg-[var(--muted)] p-4">
      <div className="text-sm font-semibold">{title}</div>
      <ul className="mt-3 grid gap-2">
        {(items.length ? items : ["None listed"]).map((item) => (
          <li key={item} className="text-sm leading-6 text-[var(--foreground)]">
            {item}
          </li>
        ))}
      </ul>
    </div>
  );
}

function ConfidenceLine({ label, body }: { label: string; body: string }) {
  return (
    <div className="rounded-md bg-[var(--muted)] px-3 py-2">
      <div className="text-xs font-semibold uppercase tracking-wide text-[var(--accent-strong)]">{label}</div>
      <div className="mt-1 text-sm leading-6 text-[var(--ink-soft)]">{body}</div>
    </div>
  );
}

function TrustCard({ title, body }: { title: string; body: string }) {
  return (
    <div className="rounded-xl border border-[var(--line)] bg-[var(--muted)] p-4">
      <div className="text-sm font-semibold">{title}</div>
      <p className="mt-2 text-sm leading-6 text-[var(--ink-soft)]">{body}</p>
    </div>
  );
}

function JourneyCard({ title, body }: { title: string; body: string }) {
  return (
    <div className="rounded-xl border border-[var(--line)] bg-[var(--muted)] p-4">
      <div className="text-sm font-semibold">{title}</div>
      <p className="mt-2 text-sm leading-6 text-[var(--ink-soft)]">{body}</p>
    </div>
  );
}

function ModelEstimateCard({
  transformer,
  localModel,
  agreement,
  view,
  onView
}: {
  transformer: TransformerResult | null | undefined;
  localModel: LocalModelResult | undefined;
  agreement: AgreementReport | undefined;
  view: "neural" | "classical";
  onView: (view: "neural" | "classical") => void;
}) {
  const hasNeural = !!transformer;
  const hasClassical = !!localModel;
  const showToggle = hasNeural && hasClassical;
  const effective: "neural" | "classical" =
    view === "neural" ? (hasNeural ? "neural" : "classical") : hasClassical ? "classical" : "neural";

  const selected =
    effective === "neural" && transformer
      ? {
          modelLabel: "DistilBERT (fine-tuned)",
          domain: transformer.topDomain,
          confidence: transformer.domainConfidence,
          preds: transformer.domainLabels.map((item) => ({ label: item.label, score: item.score })),
          note: `Test accuracy ${Math.round(transformer.accuracy * 100)}% · macro-F1 ${transformer.macroF1.toFixed(2)}`
        }
      : localModel
        ? {
            modelLabel: "TF-IDF + logistic regression",
            domain: localModel.topDomain,
            confidence: localModel.confidence,
            preds: localModel.topPredictions.map((item) => ({ label: item.domain, score: item.confidence })),
            note: `Test accuracy ${Math.round(localModel.testAccuracy * 100)}%`
          }
        : null;

  if (!selected) return null;

  return (
    <section className="mt-5 rounded-lg border border-[var(--line)] bg-white p-5 shadow-sm">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <div className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--accent-strong)]">
            <Cpu size={16} />
            Broad symptom-area estimate
          </div>
          <p className="mt-1 text-xs text-[var(--ink-soft)]">
            This is a routing hint, not a diagnosis. Disagreement between models should lower trust.
          </p>
        </div>
        {showToggle ? (
          <div className="inline-flex shrink-0 rounded-lg border border-[var(--line)] bg-[var(--muted)] p-0.5 text-xs font-semibold">
            <button
              type="button"
              onClick={() => onView("neural")}
              className={`rounded-md px-3 py-1.5 transition ${effective === "neural" ? "bg-white text-[var(--accent-strong)] shadow-sm" : "text-[var(--ink-soft)]"}`}
            >
              DistilBERT
            </button>
            <button
              type="button"
              onClick={() => onView("classical")}
              className={`rounded-md px-3 py-1.5 transition ${effective === "classical" ? "bg-white text-[var(--accent-strong)] shadow-sm" : "text-[var(--ink-soft)]"}`}
            >
              TF-IDF
            </button>
          </div>
        ) : null}
      </div>

      <div className="mt-4 grid gap-3 lg:grid-cols-2">
        <div className="rounded-md bg-[var(--foreground)] p-5 text-white">
          <div className="text-sm text-white/70">Top area</div>
          <div className="mt-2 text-2xl font-semibold">{selected.domain}</div>
          <div className="mt-2 text-sm text-white/70">Confidence {Math.round(selected.confidence * 100)}%</div>
        </div>
        <div className="rounded-md border border-[var(--line)] bg-[var(--muted)] p-5">
          <div className="text-sm text-[var(--ink-soft)]">Other possibilities</div>
          <div className="mt-2 grid gap-1.5">
            {selected.preds.slice(0, 4).map((item) => (
              <div key={item.label} className="flex items-center justify-between gap-3 text-sm">
                <span className="font-medium">{item.label}</span>
                <span className="text-[var(--ink-soft)]">{Math.round(item.score * 100)}%</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--ink-soft)]">
        <span>
          Showing: <span className="font-medium text-[var(--foreground)]">{selected.modelLabel}</span> · {selected.note}
        </span>
        {showToggle && agreement ? (
          <span className={`rounded-md px-2 py-0.5 font-medium ${agreement.agree ? "bg-[var(--accent-soft)] text-[var(--accent-strong)]" : "bg-amber-50 text-amber-800"}`}>
            {agreement.agree ? "Both models agree" : "Models differ"}
          </span>
        ) : null}
      </div>
    </section>
  );
}

function LocalEvidenceCard({ localModel }: { localModel: LocalModelResult }) {
  const evidence = localModel.sentenceEvidence ?? [];
  const ambiguityGap = localModel.ambiguityGap ?? 0;
  const ambiguityLabel =
    ambiguityGap < 0.12 ? "High ambiguity" : ambiguityGap < 0.22 ? "Moderate ambiguity" : "Low ambiguity";

  return (
    <section className="mt-5 rounded-lg border border-[var(--line)] bg-white p-5 shadow-sm">
      <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-end">
        <div>
          <div className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--accent-strong)]">
            <Cpu size={16} />
            Local model evidence
          </div>
          <p className="mt-1 text-xs text-[var(--ink-soft)]">
            This is the extra feature from the in-repo TF-IDF model: which note fragments pushed the classifier toward its domain read.
          </p>
        </div>
        <div className="flex flex-wrap gap-2 text-xs">
          <span className="rounded-full bg-[var(--muted)] px-3 py-1 font-medium text-[var(--foreground)]">
            Signal sentences: {localModel.signalSentences ?? 0}
          </span>
          <span className={`rounded-full px-3 py-1 font-medium ${ambiguityGap < 0.12 ? "bg-amber-50 text-amber-900" : ambiguityGap < 0.22 ? "bg-sky-50 text-sky-900" : "bg-emerald-50 text-emerald-900"}`}>
            {ambiguityLabel}
          </span>
        </div>
      </div>

      {evidence.length ? (
        <div className="mt-4 grid gap-3">
          {evidence.map((item, index) => (
            <div key={`${item.sentence}-${index}`} className="rounded-xl border border-[var(--line)] bg-[var(--muted)] p-4">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="rounded-full bg-white px-2.5 py-1 font-semibold text-[var(--accent-strong)]">
                  {item.topDomain}
                </span>
                <span className="rounded-full bg-white px-2.5 py-1 font-medium text-[var(--foreground)]">
                  {Math.round(item.confidence * 100)}% confidence
                </span>
                <span className="rounded-full bg-white px-2.5 py-1 font-medium text-[var(--ink-soft)]">
                  {item.matchedTerms} matched grams
                </span>
              </div>
              <p className="mt-3 text-sm leading-6 text-[var(--foreground)]">{item.sentence}</p>
            </div>
          ))}
        </div>
      ) : (
        <div className="mt-4 rounded-xl border border-[var(--line)] bg-[var(--muted)] p-4 text-sm leading-6 text-[var(--ink-soft)]">
          Generate a live brief from typed notes to see sentence-level evidence from the local model.
        </div>
      )}
    </section>
  );
}

function CoverageGapCard({ localModel }: { localModel: LocalModelResult }) {
  const coverageSignals = localModel.coverageSignals ?? [];

  if (!coverageSignals.length) return null;

  return (
    <section className="mt-5 rounded-lg border border-[var(--line)] bg-white p-5 shadow-sm">
      <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-end">
        <div>
          <div className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--accent-strong)]">
            <Cpu size={16} />
            Local coverage-gap detector
          </div>
          <p className="mt-1 text-xs text-[var(--ink-soft)]">
            This custom local NLP model checks whether the note already contains the details a clinician usually needs next, then ranks the likely gaps.
          </p>
        </div>
        <div className="text-xs text-[var(--ink-soft)]">
          {localModel.coverageModelName ? `${localModel.coverageModelName}` : "Local TF-IDF coverage model"}
        </div>
      </div>

      <div className="mt-4 grid gap-3 lg:grid-cols-[1.1fr_0.9fr]">
        <div className="grid gap-3">
          {coverageSignals.map((item) => (
            <div key={item.id} className="rounded-xl border border-[var(--line)] bg-[var(--muted)] p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-semibold">{item.title}</div>
                  <div className="mt-1 text-xs text-[var(--ink-soft)]">{item.question}</div>
                </div>
                <span
                  className={`rounded-full px-3 py-1 text-xs font-semibold ${
                    item.status === "present"
                      ? "bg-emerald-50 text-emerald-900"
                      : item.status === "missing"
                        ? "bg-amber-50 text-amber-900"
                        : "bg-sky-50 text-sky-900"
                  }`}
                >
                  {item.status === "present"
                    ? "Already in note"
                    : item.status === "missing"
                      ? "Likely missing"
                      : "Needs confirmation"}
                </span>
              </div>
              <div className="mt-3 h-2 overflow-hidden rounded-full bg-white">
                <div
                  className={`h-full rounded-full ${
                    item.status === "present"
                      ? "bg-emerald-600"
                      : item.status === "missing"
                        ? "bg-amber-500"
                        : "bg-sky-500"
                  }`}
                  style={{ width: `${Math.max(8, Math.round(Math.max(item.presentConfidence, item.missingConfidence) * 100))}%` }}
                />
              </div>
              <div className="mt-2 text-xs text-[var(--ink-soft)]">
                Present {Math.round(item.presentConfidence * 100)}% · Missing {Math.round(item.missingConfidence * 100)}%
              </div>
            </div>
          ))}
        </div>

        <div className="rounded-xl border border-[var(--line)] bg-[var(--muted)] p-4">
          <div className="text-sm font-semibold">Best next asks from the local model</div>
          <div className="mt-3 grid gap-2">
            {(localModel.suggestedQuestions?.length
              ? localModel.suggestedQuestions
              : ["The note looks fairly complete. Confirm the main concern and timeline in person."]).map((question) => (
              <div key={question} className="rounded-lg bg-white px-3 py-3 text-sm leading-6 text-[var(--foreground)]">
                {question}
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

function MultiSystemPatternCard({ localModel }: { localModel: LocalModelResult }) {
  const mix = localModel.domainMix ?? [];

  if (!mix.length) return null;

  return (
    <section className="mt-5 rounded-lg border border-[var(--line)] bg-white p-5 shadow-sm">
      <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-end">
        <div>
          <div className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--accent-strong)]">
            <Cpu size={16} />
            Multi-system note detector
          </div>
          <p className="mt-1 text-xs text-[var(--ink-soft)]">
            This is a separate local-model feature. Instead of forcing one flat label, it checks whether different sentences pull toward different symptom domains.
          </p>
        </div>
        <span
          className={`rounded-full px-3 py-1 text-xs font-semibold ${
            localModel.mixedDomainSignal
              ? "bg-amber-50 text-amber-900"
              : "bg-emerald-50 text-emerald-900"
          }`}
        >
          {localModel.mixedDomainSignal ? "Likely multi-system note" : "Mostly one dominant system"}
        </span>
      </div>

      <div className="mt-4 grid gap-3">
        {mix.slice(0, 4).map((item) => (
          <div key={item.domain} className="rounded-xl border border-[var(--line)] bg-[var(--muted)] p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="text-sm font-semibold">{item.domain}</div>
              <div className="text-xs text-[var(--ink-soft)]">
                {Math.round(item.share * 100)}% of local signal · {item.sentenceCount} sentence{item.sentenceCount === 1 ? "" : "s"}
              </div>
            </div>
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-white">
              <div
                className="h-full rounded-full bg-[var(--accent)]"
                style={{ width: `${Math.max(6, Math.round(item.share * 100))}%` }}
              />
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

function urgencyPalette(level: TriageScore["urgencyLevel"]) {
  switch (level) {
    case 5:
      return { card: "border-red-300 bg-red-600" };
    case 4:
      return { card: "border-orange-300 bg-orange-600" };
    case 3:
      return { card: "border-amber-300 bg-amber-600" };
    case 2:
      return { card: "border-teal-300 bg-teal-700" };
    default:
      return { card: "border-emerald-300 bg-emerald-700" };
  }
}

function fallbackTriage(safetyFlags: AnalysisResult["safetyFlags"]): TriageScore {
  const urgent = safetyFlags.some((flag) => flag.level !== "routine");
  return {
    score: urgent ? 70 : 25,
    level: urgent ? "Priority" : "Routine",
    urgencyLevel: urgent ? 4 : 2,
    timeframe: urgent ? "Same day or next available clinician advice" : "Bring up at the next routine visit",
    action: urgent ? "Contact a clinician today or use urgent care." : "Mention this at your next routine visit.",
    reasons: urgent
      ? [safetyFlags.find((flag) => flag.level !== "routine")?.message ?? "Clinician discussion may be needed."]
      : ["No urgent trigger terms or high severity were detected."],
    redFlags: []
  };
}

function MiniMetric({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-md bg-[var(--muted)] p-3">
      <div className="text-xs text-[var(--ink-soft)]">{label}</div>
      <div className="mt-1 text-xl font-semibold">{value}</div>
    </div>
  );
}

function DemoChip({ label, value, warn }: { label: string; value: string; warn?: boolean }) {
  return (
    <div className={`rounded-full px-3 py-1 text-xs font-medium ${warn ? "bg-amber-50 text-amber-900" : "bg-[var(--muted)] text-[var(--foreground)]"}`}>
      {label}: {value}
    </div>
  );
}

function ResultLink({
  href,
  icon,
  title,
  body
}: {
  href: string;
  icon: ReactNode;
  title: string;
  body: string;
}) {
  return (
    <Link href={href} className="rounded-lg border border-[var(--line)] bg-white p-5 shadow-sm transition hover:border-[var(--accent)] hover:shadow-md">
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent-strong)]">
          {icon}
        </div>
        <div className="text-base font-semibold">{title}</div>
      </div>
      <p className="mt-3 text-sm leading-6 text-[var(--ink-soft)]">{body}</p>
    </Link>
  );
}
