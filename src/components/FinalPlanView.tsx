"use client";

import { motion } from "framer-motion";
import { useRef, useState } from "react";
import { BudgetTab, ChecklistTab, ScheduleTab } from "./PlanTabs";
import { checklistText, downloadJSON, fmtDate, summaryText } from "@/lib/export";
import { EVENT_RULES } from "@/lib/rules";
import { inr } from "@/lib/checks";
import type { FinalPlan } from "@/types";

const TABS = [
  { id: "budget", label: "Budget", emoji: "💰" },
  { id: "schedule", label: "Schedule", emoji: "🗓️" },
  { id: "checklist", label: "Checklist", emoji: "✅" },
] as const;
type TabId = (typeof TABS)[number]["id"];

export function FinalPlanView({ plan, onReset }: { plan: FinalPlan; onReset: () => void }) {
  const [tab, setTab] = useState<TabId>("budget");
  const [toast, setToast] = useState<string | null>(null);
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const s = plan.stats;
  const rule = EVENT_RULES[plan.input.eventType];

  const flash = (t: string) => {
    setToast(t);
    setTimeout(() => setToast(null), 2200);
  };
  const copy = async (text: string, msg: string) => {
    try {
      await navigator.clipboard.writeText(text);
      flash(msg);
    } catch {
      flash("Couldn't access the clipboard");
    }
  };
  const share = async () => {
    const text = summaryText(plan);
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ title: "Event plan", text });
        return;
      } catch {
        /* cancelled → fall through to copy */
      }
    }
    copy(text, "Summary copied. Paste it anywhere!");
  };

  const onKey = (e: React.KeyboardEvent, i: number) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    const next = (i + (e.key === "ArrowRight" ? 1 : TABS.length - 1)) % TABS.length;
    setTab(TABS[next].id);
    tabRefs.current[TABS[next].id]?.focus();
  };

  const btn =
    "rounded-xl border border-line bg-surface px-3.5 py-2 text-sm font-bold transition hover:border-violet-500 hover:bg-surface2 active:scale-[0.98]";

  return (
    <motion.section initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} aria-label="Final plan" className="space-y-4">
      <h2 className="print-title text-2xl font-black">
        {rule.emoji} {rule.label} plan · {fmtDate(plan.input.date)} · {plan.input.guests} guests · {inr(plan.input.budget)}
      </h2>

      {/* Trust badge */}
      <div
        className={`card flex flex-col gap-3 border-2 p-4 sm:flex-row sm:items-center ${
          s.approved ? "border-emerald-500/50" : "border-amber-500/60"
        }`}
      >
        <div
          className={`grid h-14 w-14 shrink-0 place-items-center rounded-2xl text-3xl font-black text-white ${
            s.approved ? "bg-gradient-to-br from-emerald-500 to-teal-500" : "bg-gradient-to-br from-amber-500 to-orange-500"
          }`}
          aria-hidden
        >
          {s.approved ? "✓" : "!"}
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-lg font-black leading-tight">
            {s.approved ? "Verified by Devil's Advocate" : "Best version after review"}: {s.score}/10
          </p>
          <p className="text-sm text-muted">
            {s.issuesFixed} issue{s.issuesFixed === 1 ? "" : "s"} fixed in {s.rounds} round{s.rounds === 1 ? "" : "s"} ·{" "}
            {s.checksPassed}/{s.checksTotal} automated checks passed
            {!s.approved && " · remaining risks are listed below"}
          </p>
        </div>
        {plan.mode === "demo" && (
          <span className="w-fit rounded-full border border-line bg-surface2 px-3 py-1 text-xs font-bold text-muted">Replayed recorded run</span>
        )}
      </div>

      {/* Actions */}
      <div className="no-print flex flex-wrap items-center gap-2">
        <button type="button" className={btn} onClick={() => downloadJSON(plan)}>
          ⬇ Download JSON
        </button>
        <button type="button" className={btn} onClick={() => window.print()}>
          🖨 Print / Save as PDF
        </button>
        <button type="button" className={btn} onClick={() => copy(checklistText(plan), "Checklist copied!")}>
          📋 Copy checklist
        </button>
        <button type="button" className={btn} onClick={share}>
          📣 Share summary
        </button>
        <button type="button" className={`${btn} ml-auto`} onClick={onReset}>
          ↺ Plan another
        </button>
      </div>
      <p role="status" aria-live="polite" className="no-print h-5 text-sm font-semibold text-emerald-600 dark:text-emerald-400">
        {toast}
      </p>

      {/* Tabs */}
      <div className="card p-4 sm:p-6">
        <div role="tablist" aria-label="Plan sections" className="no-print mb-5 inline-flex w-full gap-1 rounded-2xl bg-surface2 p-1 sm:w-auto">
          {TABS.map((t, i) => (
            <button
              key={t.id}
              ref={(el) => {
                tabRefs.current[t.id] = el;
              }}
              role="tab"
              id={`tab-${t.id}`}
              aria-selected={tab === t.id}
              aria-controls={`panel-${t.id}`}
              tabIndex={tab === t.id ? 0 : -1}
              onClick={() => setTab(t.id)}
              onKeyDown={(e) => onKey(e, i)}
              className={`flex-1 rounded-xl px-4 py-2 text-sm font-bold transition sm:flex-none ${
                tab === t.id ? "bg-surface shadow-sm" : "text-muted hover:text-fg"
              }`}
            >
              <span aria-hidden>{t.emoji}</span> {t.label}
            </button>
          ))}
        </div>

        {TABS.map((t) => (
          <div
            key={t.id}
            role="tabpanel"
            id={`panel-${t.id}`}
            aria-labelledby={`tab-${t.id}`}
            className={`${tab === t.id ? "block" : "hidden"} print-block mb-6 last:mb-0`}
          >
            <h3 className="print-title mb-2 mt-4 text-xl font-extrabold">{t.label}</h3>
            {t.id === "budget" && <BudgetTab plan={plan} />}
            {t.id === "schedule" && <ScheduleTab plan={plan} />}
            {t.id === "checklist" && <ChecklistTab plan={plan} />}
          </div>
        ))}
      </div>

      {plan.remainingRisks.length > 0 && (
        <div className="card p-4 sm:p-5">
          <h3 className="mb-2 font-extrabold">⚠️ Risks to watch on the day</h3>
          <ul className="list-inside list-disc space-y-1 text-sm text-muted marker:text-rose-500">
            {plan.remainingRisks.map((r, i) => (
              <li key={i}>{r}</li>
            ))}
          </ul>
        </div>
      )}
    </motion.section>
  );
}
