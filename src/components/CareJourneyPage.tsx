"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { CalendarDays, Clock3, Pill, ShieldAlert } from "lucide-react";
import { sampleCaseMap } from "@/lib/demoCases";
import { STORAGE_KEYS } from "@/lib/storage";
import type { CareJourneyState, JourneyCheckIn } from "@/lib/types";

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

const emptyCheckIn: JourneyCheckIn = {
  id: "draft-initial",
  dayLabel: "",
  symptomLoad: 4,
  energy: 5,
  sleepHours: 7,
  sideEffects: "",
  note: ""
};

export function CareJourneyPage() {
  const [journey, setJourney] = useState<CareJourneyState>(emptyJourney);
  const [sampleId, setSampleId] = useState("");
  const [newReminder, setNewReminder] = useState("");
  const [newCheckIn, setNewCheckIn] = useState<JourneyCheckIn>({
    ...emptyCheckIn,
    dayLabel: "Day 1"
  });

  useEffect(() => {
    const savedJourney = window.localStorage.getItem(STORAGE_KEYS.careJourney);
    const savedSample = window.localStorage.getItem(STORAGE_KEYS.sampleCase);
    if (savedSample) setSampleId(savedSample);
    if (!savedJourney) return;
    try {
      setJourney({ ...emptyJourney, ...(JSON.parse(savedJourney) as CareJourneyState) });
    } catch {
    }
  }, []);

  useEffect(() => {
    window.localStorage.setItem(STORAGE_KEYS.careJourney, JSON.stringify(journey));
  }, [journey]);

  const sampleTitle = sampleId ? sampleCaseMap[sampleId]?.title ?? "" : "";
  const checkInAverage = useMemo(() => {
    if (!journey.checkIns.length) return null;
    const total = journey.checkIns.reduce((sum, item) => sum + item.symptomLoad, 0);
    return Math.round((total / journey.checkIns.length) * 10) / 10;
  }, [journey.checkIns]);

  function updateField<K extends keyof CareJourneyState>(key: K, value: CareJourneyState[K]) {
    setJourney((current) => ({ ...current, [key]: value }));
  }

  function addReminder() {
    const trimmed = newReminder.trim();
    if (!trimmed) return;
    updateField("reminders", [...journey.reminders, trimmed]);
    setNewReminder("");
  }

  function removeReminder(index: number) {
    updateField(
      "reminders",
      journey.reminders.filter((_, currentIndex) => currentIndex !== index)
    );
  }

  function addCheckIn() {
    if (!newCheckIn.dayLabel.trim() && !newCheckIn.note.trim()) return;
    updateField("checkIns", [
      ...journey.checkIns,
      { ...newCheckIn, id: `checkin-${Date.now()}` }
    ]);
    setNewCheckIn({
      ...emptyCheckIn,
      id: `draft-${Date.now()}`,
      dayLabel: `Day ${journey.checkIns.length + 2}`
    });
  }

  function removeCheckIn(id: string) {
    updateField(
      "checkIns",
      journey.checkIns.filter((item) => item.id !== id)
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
      <div className="mb-5 flex flex-col justify-between gap-3 lg:flex-row lg:items-end">
        <div>
          <h1 className="text-2xl font-semibold">After-visit and between-visit loop</h1>
          <p className="mt-1 max-w-3xl text-sm leading-6 text-[var(--ink-soft)]">
            Capture what the clinician said, what changed, what to watch, and what happened over the next few days.
          </p>
        </div>
        <Link
          href="/results"
          className="inline-flex h-10 items-center justify-center rounded-md bg-[var(--accent)] px-4 text-sm font-semibold text-white"
        >
          Back to Results
        </Link>
      </div>

      {sampleTitle ? (
        <div className="mb-4 rounded-2xl border border-[var(--line)] bg-white p-4 shadow-sm">
          <div className="text-sm font-semibold">Loaded from sample</div>
          <p className="mt-1 text-sm text-[var(--ink-soft)]">{sampleTitle}</p>
        </div>
      ) : null}

      <div className="grid gap-4 xl:grid-cols-[1.1fr_0.9fr]">
        <section className="rounded-2xl border border-[var(--line)] bg-white p-5 shadow-sm">
          <h2 className="text-lg font-semibold">Visit capture</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <Field
              label="Visit date"
              value={journey.visitDate}
              onChange={(value) => updateField("visitDate", value)}
              placeholder="2026-07-08"
            />
            <Field
              label="Medication changes"
              value={journey.medicationChanges}
              onChange={(value) => updateField("medicationChanges", value)}
              placeholder="Started magnesium, lowered dose, changed timing..."
            />
          </div>
          <div className="mt-4 grid gap-4">
            <Area
              label="Clinician takeaways"
              value={journey.clinicianTakeaways}
              onChange={(value) => updateField("clinicianTakeaways", value)}
              placeholder="What the clinician thought was most likely going on"
            />
            <Area
              label="Next steps"
              value={journey.nextSteps}
              onChange={(value) => updateField("nextSteps", value)}
              placeholder="Tests, referrals, dose changes, or home monitoring"
            />
            <Area
              label="Follow-up questions"
              value={journey.followUpQuestions}
              onChange={(value) => updateField("followUpQuestions", value)}
              placeholder="What still needs to be asked at the next message or visit"
            />
            <Area
              label="Watch-fors"
              value={journey.watchFors}
              onChange={(value) => updateField("watchFors", value)}
              placeholder="Symptoms that should trigger a call, urgent care, or emergency evaluation"
            />
          </div>
        </section>

        <section className="grid gap-4">
          <div className="rounded-2xl border border-[var(--line)] bg-white p-5 shadow-sm">
            <h2 className="text-lg font-semibold">Quick status</h2>
            <div className="mt-4 grid gap-3 sm:grid-cols-3">
              <Metric icon={<CalendarDays size={17} />} label="Check-ins" value={journey.checkIns.length} />
              <Metric icon={<Pill size={17} />} label="Reminders" value={journey.reminders.length} />
              <Metric icon={<Clock3 size={17} />} label="Avg symptom load" value={checkInAverage ?? "--"} />
            </div>
          </div>

          <div className="rounded-2xl border border-[var(--line)] bg-white p-5 shadow-sm">
            <div className="flex items-start gap-3">
              <ShieldAlert size={18} className="mt-0.5 text-amber-700" />
              <div>
                <div className="text-sm font-semibold">Safety note</div>
                <p className="mt-1 text-sm leading-6 text-[var(--ink-soft)]">
                  This page is a patient memory and follow-up tool. If the watch-for symptoms happen, do not wait for the next check-in.
                </p>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-[var(--line)] bg-white p-5 shadow-sm">
            <h2 className="text-lg font-semibold">Follow-up reminders</h2>
            <div className="mt-3 flex gap-2">
              <input
                value={newReminder}
                onChange={(event) => setNewReminder(event.target.value)}
                placeholder="Book MRI, send message, refill med..."
                className="h-10 flex-1 rounded-xl border border-[var(--line)] bg-white px-3 text-sm outline-none focus:border-[var(--accent)] focus:ring-4 focus:ring-[var(--accent-ring)]"
              />
              <button
                type="button"
                onClick={addReminder}
                className="inline-flex h-10 items-center justify-center rounded-xl bg-[var(--accent)] px-4 text-sm font-semibold text-white"
              >
                Add
              </button>
            </div>
            <div className="mt-3 grid gap-2">
              {journey.reminders.length ? (
                journey.reminders.map((reminder, index) => (
                  <div key={`${reminder}-${index}`} className="flex items-center justify-between gap-3 rounded-xl border border-[var(--line)] bg-[var(--muted)] px-3 py-2 text-sm">
                    <span>{reminder}</span>
                    <button type="button" onClick={() => removeReminder(index)} className="text-xs font-semibold text-[var(--danger)]">
                      Remove
                    </button>
                  </div>
                ))
              ) : (
                <p className="text-sm text-[var(--ink-soft)]">No reminders yet.</p>
              )}
            </div>
          </div>
        </section>
      </div>

      <section className="mt-4 rounded-2xl border border-[var(--line)] bg-white p-5 shadow-sm">
        <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-end">
          <div>
            <h2 className="text-lg font-semibold">Between-visit check-ins</h2>
            <p className="mt-1 text-sm leading-6 text-[var(--ink-soft)]">
              Log symptom load, energy, sleep, side effects, and one short note for the day.
            </p>
          </div>
        </div>

        <div className="mt-4 grid gap-3 rounded-2xl border border-[var(--line)] bg-[var(--muted)] p-4 md:grid-cols-[0.9fr_0.7fr_0.7fr_0.9fr_1.4fr_auto]">
          <Field
            label="Day label"
            value={newCheckIn.dayLabel}
            onChange={(value) => setNewCheckIn((current) => ({ ...current, dayLabel: value }))}
            placeholder="Day 4"
          />
          <NumberField
            label="Symptom load"
            value={newCheckIn.symptomLoad}
            onChange={(value) => setNewCheckIn((current) => ({ ...current, symptomLoad: value }))}
          />
          <NumberField
            label="Energy"
            value={newCheckIn.energy}
            onChange={(value) => setNewCheckIn((current) => ({ ...current, energy: value }))}
          />
          <Field
            label="Sleep hours"
            value={String(newCheckIn.sleepHours)}
            onChange={(value) =>
              setNewCheckIn((current) => ({
                ...current,
                sleepHours: Number(value) || 0
              }))
            }
            placeholder="7"
          />
          <Field
            label="Side effects"
            value={newCheckIn.sideEffects}
            onChange={(value) => setNewCheckIn((current) => ({ ...current, sideEffects: value }))}
            placeholder="Nausea, cramps, headache"
          />
          <div className="flex items-end">
            <button
              type="button"
              onClick={addCheckIn}
              className="inline-flex h-10 w-full items-center justify-center rounded-xl bg-[var(--accent)] px-4 text-sm font-semibold text-white"
            >
              Add
            </button>
          </div>
          <div className="md:col-span-6">
            <Area
              label="Daily note"
              value={newCheckIn.note}
              onChange={(value) => setNewCheckIn((current) => ({ ...current, note: value }))}
              placeholder="What changed today, what helped, what felt worse"
              rows={2}
            />
          </div>
        </div>

        <div className="mt-4 grid gap-3">
          {journey.checkIns.length ? (
            journey.checkIns.map((item) => (
              <div key={item.id} className="grid gap-3 rounded-2xl border border-[var(--line)] bg-white p-4 md:grid-cols-[0.8fr_0.8fr_0.8fr_0.9fr_1fr_auto]">
                <div>
                  <div className="text-xs text-[var(--ink-soft)]">Day</div>
                  <div className="mt-1 text-sm font-semibold">{item.dayLabel}</div>
                </div>
                <div>
                  <div className="text-xs text-[var(--ink-soft)]">Symptom load</div>
                  <div className="mt-1 text-sm font-semibold">{item.symptomLoad}/10</div>
                </div>
                <div>
                  <div className="text-xs text-[var(--ink-soft)]">Energy</div>
                  <div className="mt-1 text-sm font-semibold">{item.energy}/10</div>
                </div>
                <div>
                  <div className="text-xs text-[var(--ink-soft)]">Sleep</div>
                  <div className="mt-1 text-sm font-semibold">{item.sleepHours} h</div>
                </div>
                <div>
                  <div className="text-xs text-[var(--ink-soft)]">Note</div>
                  <div className="mt-1 text-sm leading-6 text-[var(--foreground)]">
                    {item.note || item.sideEffects || "No note recorded"}
                  </div>
                </div>
                <div className="flex items-start justify-end">
                  <button type="button" onClick={() => removeCheckIn(item.id)} className="text-xs font-semibold text-[var(--danger)]">
                    Remove
                  </button>
                </div>
              </div>
            ))
          ) : (
            <p className="text-sm text-[var(--ink-soft)]">No follow-up check-ins yet.</p>
          )}
        </div>
      </section>
    </div>
  );
}

function Metric({ icon, label, value }: { icon: ReactNode; label: string; value: number | string }) {
  return (
    <div className="rounded-xl bg-[var(--muted)] p-3">
      <div className="flex items-center gap-2 text-xs text-[var(--ink-soft)]">
        {icon}
        {label}
      </div>
      <div className="mt-1 text-2xl font-semibold">{value}</div>
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
  placeholder
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
}) {
  return (
    <div>
      <label className="text-xs font-medium text-[var(--ink-soft)]">{label}</label>
      <input
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        className="mt-1 h-10 w-full rounded-xl border border-[var(--line)] bg-white px-3 text-sm outline-none focus:border-[var(--accent)] focus:ring-4 focus:ring-[var(--accent-ring)]"
      />
    </div>
  );
}

function NumberField({
  label,
  value,
  onChange
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
}) {
  return (
    <div>
      <label className="text-xs font-medium text-[var(--ink-soft)]">{label}</label>
      <input
        type="number"
        min={0}
        max={10}
        value={value}
        onChange={(event) => onChange(Number(event.target.value) || 0)}
        className="mt-1 h-10 w-full rounded-xl border border-[var(--line)] bg-white px-3 text-sm outline-none focus:border-[var(--accent)] focus:ring-4 focus:ring-[var(--accent-ring)]"
      />
    </div>
  );
}

function Area({
  label,
  value,
  onChange,
  placeholder,
  rows = 3
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  rows?: number;
}) {
  return (
    <div>
      <label className="text-xs font-medium text-[var(--ink-soft)]">{label}</label>
      <textarea
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        rows={rows}
        className="mt-1 w-full resize-none rounded-xl border border-[var(--line)] bg-white px-3 py-2 text-sm outline-none focus:border-[var(--accent)] focus:ring-4 focus:ring-[var(--accent-ring)]"
      />
    </div>
  );
}
