"use client";

import { useId, useState } from "react";
import { EVENT_RULES, EVENT_TYPE_LIST, minimumBudget } from "@/lib/rules";
import { validateInput, type ValidationError } from "@/lib/validate";
import { inr } from "@/lib/checks";
import type { EventType } from "@/types";

export interface FormValues {
  eventType: EventType;
  date: string;
  budget: number | null;
  guests: number | null;
}

export function localISODate(offsetDays = 0): string {
  const d = new Date(Date.now() + offsetDays * 86_400_000);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

interface Props {
  values: FormValues;
  onChange: (v: FormValues) => void;
  onSubmit: () => void;
  onSample: () => void;
  demo: boolean;
  onDemo: (on: boolean) => void;
  busy: boolean;
  serverField?: { field: string; message: string } | null;
}

export function PlanForm({ values, onChange, onSubmit, onSample, demo, onDemo, busy, serverField }: Props) {
  const uid = useId();
  const [showErrors, setShowErrors] = useState(false);

  const result = validateInput({
    eventType: values.eventType,
    date: values.date,
    budget: values.budget ?? NaN,
    guests: values.guests ?? NaN,
  });
  const err: ValidationError | null = result.ok ? null : result.error;
  const fieldErr = (f: ValidationError["field"]) =>
    showErrors && err?.field === f ? err : serverField?.field === f ? { message: serverField.message, suggestion: undefined } : null;

  const perGuest = values.budget && values.guests ? values.budget / values.guests : null;
  const rule = EVENT_RULES[values.eventType];

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (demo || !err) {
      onSubmit();
    } else {
      setShowErrors(true);
    }
  };

  const inputCls = (bad: boolean) =>
    `w-full rounded-xl border bg-surface2 px-4 py-3 text-base font-semibold outline-none transition placeholder:font-normal placeholder:text-muted focus:border-violet-500 focus:ring-4 focus:ring-violet-500/15 ${
      bad ? "border-rose-500" : "border-line"
    }`;

  const dateErr = fieldErr("date");
  const budgetErr = fieldErr("budget");
  const guestErr = fieldErr("guests");

  return (
    <form onSubmit={submit} noValidate className="card mx-auto w-full max-w-3xl p-5 sm:p-7" aria-label="Event details">
      <fieldset className="mb-6">
        <legend className="mb-3 text-sm font-bold">What are we planning?</legend>
        <div role="radiogroup" aria-label="Event type" className="grid grid-cols-2 gap-2 sm:grid-cols-5">
          {EVENT_TYPE_LIST.map((t) => {
            const r = EVENT_RULES[t];
            const on = values.eventType === t;
            return (
              <button
                key={t}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => onChange({ ...values, eventType: t })}
                className={`rounded-2xl border p-3 text-left transition ${
                  on
                    ? "border-violet-500 bg-violet-500/10 ring-4 ring-violet-500/15"
                    : "border-line bg-surface2 hover:border-violet-500/50"
                }`}
              >
                <span className="text-2xl" aria-hidden>
                  {r.emoji}
                </span>
                <span className="mt-1 block text-sm font-bold">{r.label}</span>
                <span className="block text-[11px] leading-tight text-muted">{r.blurb}</span>
              </button>
            );
          })}
        </div>
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-3">
        <div>
          <label htmlFor={`${uid}-date`} className="mb-1.5 block text-sm font-bold">
            Event date
          </label>
          <input
            id={`${uid}-date`}
            type="date"
            min={localISODate(0)}
            value={values.date}
            onChange={(e) => onChange({ ...values, date: e.target.value })}
            aria-invalid={Boolean(dateErr)}
            aria-describedby={`${uid}-date-h`}
            className={inputCls(Boolean(dateErr))}
          />
          <p id={`${uid}-date-h`} className={`mt-1.5 min-h-[2.5rem] text-xs ${dateErr ? "text-rose-500" : "text-muted"}`} role={dateErr ? "alert" : undefined}>
            {dateErr ? dateErr.message : "Deadlines are counted back from this day."}
          </p>
        </div>
        <div>
          <label htmlFor={`${uid}-budget`} className="mb-1.5 block text-sm font-bold">
            Total budget (INR)
          </label>
          <div className="relative">
            <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 font-bold text-muted" aria-hidden>
              ₹
            </span>
            <input
              id={`${uid}-budget`}
              inputMode="numeric"
              autoComplete="off"
              placeholder="20,000"
              value={values.budget === null ? "" : values.budget.toLocaleString("en-IN")}
              onChange={(e) => {
                const digits = e.target.value.replace(/[^0-9]/g, "").slice(0, 9);
                onChange({ ...values, budget: digits ? Number(digits) : null });
              }}
              aria-invalid={Boolean(budgetErr)}
              aria-describedby={`${uid}-budget-h`}
              className={`${inputCls(Boolean(budgetErr))} pl-8`}
            />
          </div>
          <p id={`${uid}-budget-h`} className={`mt-1.5 min-h-[2.5rem] text-xs ${budgetErr ? "text-rose-500" : "text-muted"}`} role={budgetErr ? "alert" : undefined}>
            {budgetErr
              ? budgetErr.message
              : perGuest
                ? `≈ ${inr(perGuest)} per guest · ${rule.label.toLowerCase()} floor ${inr(rule.minPerGuest)}`
                : "Everything must fit inside this."}
            {budgetErr?.suggestion ? <span className="mt-0.5 block font-semibold">{budgetErr.suggestion}</span> : null}
          </p>
        </div>
        <div>
          <label htmlFor={`${uid}-guests`} className="mb-1.5 block text-sm font-bold">
            Number of guests
          </label>
          <input
            id={`${uid}-guests`}
            inputMode="numeric"
            autoComplete="off"
            placeholder="300"
            value={values.guests === null ? "" : String(values.guests)}
            onChange={(e) => {
              const digits = e.target.value.replace(/[^0-9]/g, "").slice(0, 4);
              onChange({ ...values, guests: digits ? Number(digits) : null });
            }}
            aria-invalid={Boolean(guestErr)}
            aria-describedby={`${uid}-guests-h`}
            className={inputCls(Boolean(guestErr))}
          />
          <p id={`${uid}-guests-h`} className={`mt-1.5 min-h-[2.5rem] text-xs ${guestErr ? "text-rose-500" : "text-muted"}`} role={guestErr ? "alert" : undefined}>
            {guestErr ? guestErr.message : "Between 5 and 5,000 people."}
          </p>
        </div>
      </div>

      <div className="mt-2 flex flex-col gap-3 sm:flex-row sm:items-center">
        <button
          type="submit"
          disabled={busy}
          className="group relative inline-flex flex-1 items-center justify-center gap-2 overflow-hidden rounded-2xl bg-gradient-to-r from-violet-600 via-blue-600 to-rose-600 px-6 py-4 text-base font-extrabold text-white shadow-lg shadow-violet-500/25 transition hover:brightness-110 active:scale-[0.99] disabled:opacity-60"
        >
          {busy ? "The Trio is working…" : demo ? "▶ Replay the recorded run" : "Assemble the Trio"}
          {!busy && <span aria-hidden>→</span>}
        </button>
        <button
          type="button"
          onClick={onSample}
          disabled={busy}
          className="rounded-2xl border border-line bg-surface2 px-5 py-4 text-sm font-bold transition hover:border-violet-500 disabled:opacity-60"
        >
          🔥 Try a tough sample
        </button>
      </div>

      <div className="mt-4 flex items-center justify-between gap-3 rounded-xl bg-surface2 px-4 py-3">
        <div>
          <p id={`${uid}-demo`} className="text-sm font-bold">
            Demo Mode
          </p>
          <p className="text-xs text-muted">Replays a recorded run (College Fest · 300 guests · ₹20,000). Never fails.</p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={demo}
          aria-labelledby={`${uid}-demo`}
          onClick={() => onDemo(!demo)}
          className={`relative h-7 w-12 shrink-0 rounded-full transition ${demo ? "bg-violet-600" : "bg-slate-400/50"}`}
        >
          <span className={`absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-all ${demo ? "left-[1.4rem]" : "left-0.5"}`} />
        </button>
      </div>
    </form>
  );
}

export { minimumBudget };
