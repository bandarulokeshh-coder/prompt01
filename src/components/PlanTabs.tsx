"use client";

import { useMemo, useState, useCallback } from "react";
import { inr, toMinutes } from "@/lib/checks";
import { budgetDiff } from "@/lib/export";
import type { FinalPlan } from "@/types";

const PALETTE = ["#8b5cf6", "#3b82f6", "#06b6d4", "#10b981", "#f59e0b", "#f43f5e", "#ec4899", "#6366f1", "#84cc16", "#14b8a6", "#a855f7"];
const CONTINGENCY_RE = /contingenc|buffer|reserve|emergency/i;

function Donut({ items, total, label }: { items: { category: string; amount: number }[]; total: number; label: string }) {
  const R = 70;
  const C = 2 * Math.PI * R;
  // Pre-compute offsets to avoid mutating a variable during render
  const offsets = items.reduce((acc, it) => {
    const len = (it.amount / Math.max(total, 1)) * C;
    acc.push(acc.length === 0 ? 0 : acc[acc.length - 1] + len);
    return acc;
  }, [] as number[]);

  return (
    <div className="flex flex-col items-center gap-4">
      <svg viewBox="0 0 200 200" className="h-52 w-52 -rotate-90" role="img" aria-label={`Budget split donut chart, total ${inr(total)}`}>
        <circle cx="100" cy="100" r={R} fill="none" stroke="var(--line)" strokeWidth="26" />
        {items.map((it, i) => {
          const len = (it.amount / Math.max(total, 1)) * C;
          const offset = offsets[i];
          return (
            <circle
              key={it.category + i}
              cx="100"
              cy="100"
              r={R}
              fill="none"
              stroke={CONTINGENCY_RE.test(it.category) ? "#f59e0b" : PALETTE[i % PALETTE.length]}
              strokeWidth="26"
              strokeDasharray={`${Math.max(len - 1.5, 0)} ${C}`}
              strokeDashoffset={-offset}
            >
              <title>{`${it.category}: ${inr(it.amount)}`}</title>
            </circle>
          );
        })}
        <g transform="rotate(90 100 100)">
          <text x="100" y="95" textAnchor="middle" fontSize="11" fill="var(--muted)" fontWeight="700">
            {label}
          </text>
          <text x="100" y="116" textAnchor="middle" fontSize="19" fill="var(--fg)" fontWeight="900">
            {inr(total)}
          </text>
        </g>
      </svg>
      <ul className="grid w-full grid-cols-1 gap-1 text-xs sm:grid-cols-2">
        {items.map((it, i) => (
          <li key={it.category + i} className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: CONTINGENCY_RE.test(it.category) ? "#f59e0b" : PALETTE[i % PALETTE.length] }} aria-hidden />
            <span className="truncate">{it.category}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function ChangeNote({ text }: { text: string }) {
  if (!text || /^first draft/i.test(text)) return null;
  return (
    <p className="mb-4 rounded-xl border border-blue-500/30 bg-blue-500/[0.07] px-3 py-2 text-sm">
      <span className="font-bold text-blue-600 dark:text-blue-300">🛠️ What the Workhorse changed after review: </span>
      {text}
    </p>
  );
}

/* ───────────── Budget ───────────── */
export function BudgetTab({ plan }: { plan: FinalPlan }) {
  const [showDiff, setShowDiff] = useState(false);
  const hist = plan.history.budget;
  const first = hist[0]?.result.content;
  const final = plan.deliverables.budget.content;
  const canDiff = hist.length > 1 && Boolean(first);
  const diff = useMemo(() => (first ? budgetDiff(first, final) : []), [first, final]);
  const sumBefore = first ? first.items.reduce((s, i) => s + i.amount, 0) : 0;
  const perGuest = final.total / plan.input.guests;
  const contingency = final.items.filter((i) => CONTINGENCY_RE.test(i.category)).reduce((s, i) => s + i.amount, 0);
  const sumFinal = final.items.reduce((s, i) => s + i.amount, 0);

  return (
    <div>
      <ChangeNote text={plan.deliverables.budget.revision_notes} />
      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { l: "Total budget", v: inr(final.total) },
          { l: "Per guest", v: inr(perGuest) },
          { l: "Contingency", v: `${inr(contingency)} · ${((contingency / final.total) * 100).toFixed(1)}%`, hl: true },
          { l: "Line items sum", v: inr(sumFinal), ok: Math.abs(sumFinal - final.total) < 0.01 },
        ].map((s) => (
          <div key={s.l} className={`rounded-xl border p-3 ${s.hl ? "border-amber-500/50 bg-amber-500/10" : "border-line bg-surface2"}`}>
            <p className="text-[11px] font-bold uppercase tracking-wide text-muted">{s.l}</p>
            <p className="mt-0.5 text-base font-black sm:text-lg">
              {s.v} {s.ok ? <span className="text-emerald-500" aria-label="matches total">✓</span> : null}
            </p>
          </div>
        ))}
      </div>

      {canDiff && (
        <div className="no-print mb-3 flex items-center gap-2">
          <div role="group" aria-label="Budget version" className="inline-flex rounded-xl border border-line bg-surface2 p-1 text-sm font-bold">
            <button type="button" aria-pressed={!showDiff} onClick={() => setShowDiff(false)} className={`rounded-lg px-3 py-1.5 ${!showDiff ? "bg-surface shadow" : "text-muted"}`}>
              Final
            </button>
            <button type="button" aria-pressed={showDiff} onClick={() => setShowDiff(true)} className={`rounded-lg px-3 py-1.5 ${showDiff ? "bg-surface shadow" : "text-muted"}`}>
              Round 1 vs Final
            </button>
          </div>
          {showDiff && (
            <span className="text-xs text-rose-500">
              Round 1 lines added up to <b>{inr(sumBefore)}</b> against a {inr(first!.total)} total.
            </span>
          )}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
        <div className="overflow-x-auto">
          {showDiff ? (
            <table className="w-full min-w-[480px] text-sm">
              <thead>
                <tr className="border-b border-line text-left text-xs uppercase tracking-wide text-muted">
                  <th className="py-2 pr-2">Category</th>
                  <th className="py-2 text-right">Round 1</th>
                  <th className="py-2 text-right">Final</th>
                  <th className="py-2 text-right">Δ</th>
                </tr>
              </thead>
              <tbody>
                {diff.map((r, i) => {
                  const d = (r.after ?? 0) - (r.before ?? 0);
                  return (
                    <tr key={i} className="border-b border-line/60">
                      <td className="py-2 pr-2 font-semibold">
                        {r.category}
                        {r.before === null && <span className="ml-2 rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-black text-emerald-600 dark:text-emerald-300">NEW</span>}
                        {r.after === null && <span className="ml-2 rounded bg-rose-500/15 px-1.5 py-0.5 text-[10px] font-black text-rose-500">REMOVED</span>}
                      </td>
                      <td className="py-2 text-right tabular-nums text-muted">{r.before === null ? "—" : inr(r.before)}</td>
                      <td className="py-2 text-right font-bold tabular-nums">{r.after === null ? "—" : inr(r.after)}</td>
                      <td className={`py-2 text-right font-bold tabular-nums ${d < 0 ? "text-emerald-500" : d > 0 ? "text-blue-500" : "text-muted"}`}>
                        {d === 0 ? "·" : `${d > 0 ? "+" : "−"}${inr(Math.abs(d))}`}
                      </td>
                    </tr>
                  );
                })}
                <tr className="font-black">
                  <td className="py-2">Sum of lines</td>
                  <td className="py-2 text-right tabular-nums text-rose-500">{inr(sumBefore)}</td>
                  <td className="py-2 text-right tabular-nums text-emerald-500">{inr(sumFinal)}</td>
                  <td />
                </tr>
              </tbody>
            </table>
          ) : (
            <table className="w-full min-w-[480px] text-sm">
              <thead>
                <tr className="border-b border-line text-left text-xs uppercase tracking-wide text-muted">
                  <th className="py-2 pr-2">Category</th>
                  <th className="py-2 text-right">Amount</th>
                  <th className="py-2 text-right">Share</th>
                  <th className="hidden py-2 pl-4 sm:table-cell">Why</th>
                </tr>
              </thead>
              <tbody>
                {final.items.map((it, i) => {
                  const cont = CONTINGENCY_RE.test(it.category);
                  return (
                    <tr key={i} className={`border-b border-line/60 ${cont ? "bg-amber-500/10" : ""}`}>
                      <td className="py-2 pr-2 font-semibold">
                        <span className="mr-2 inline-block h-2.5 w-2.5 rounded-sm align-middle" style={{ background: cont ? "#f59e0b" : PALETTE[i % PALETTE.length] }} aria-hidden />
                        {it.category}
                        {cont && <span className="ml-2 rounded bg-amber-500 px-1.5 py-0.5 text-[10px] font-black text-black">SAFETY NET</span>}
                      </td>
                      <td className="py-2 text-right font-bold tabular-nums">{inr(it.amount)}</td>
                      <td className="py-2 text-right tabular-nums text-muted">{((it.amount / final.total) * 100).toFixed(1)}%</td>
                      <td className="hidden py-2 pl-4 text-xs text-muted sm:table-cell">{it.reason}</td>
                    </tr>
                  );
                })}
                <tr className="font-black">
                  <td className="py-2.5">Total</td>
                  <td className="py-2.5 text-right tabular-nums">{inr(sumFinal)}</td>
                  <td className="py-2.5 text-right tabular-nums">100%</td>
                  <td className="hidden sm:table-cell" />
                </tr>
              </tbody>
            </table>
          )}
        </div>
        <Donut items={final.items} total={final.total} label="TOTAL" />
      </div>
      {plan.deliverables.budget.assumptions.length > 0 && (
        <p className="mt-4 text-xs text-muted">
          <b className="text-fg">Assumptions:</b> {plan.deliverables.budget.assumptions.join(" · ")}
        </p>
      )}
    </div>
  );
}

/* ───────────── Schedule ───────────── */
function slotStyle(activity: string): { bar: string; bg: string; emoji: string } {
  const a = activity.toLowerCase();
  if (/set-?up|tear-?down|clean|pack|sound check|load/.test(a)) return { bar: "bg-slate-500", bg: "bg-slate-500/10", emoji: "🧰" };
  if (/lunch|dinner|break|snack|tea|refresh|cake|meal|feast/.test(a)) return { bar: "bg-amber-500", bg: "bg-amber-500/10", emoji: "🍽️" };
  if (/inaugur|welcome|valedictor|clos|ceremony|prize|award|speech|keynote/.test(a)) return { bar: "bg-violet-500", bg: "bg-violet-500/10", emoji: "🎤" };
  if (/cultural|music|dance|perform|entertain|dj|game|fun/.test(a)) return { bar: "bg-pink-500", bg: "bg-pink-500/10", emoji: "🎭" };
  if (/regist|gate|check-?in|arriv/.test(a)) return { bar: "bg-cyan-500", bg: "bg-cyan-500/10", emoji: "🎟️" };
  return { bar: "bg-blue-500", bg: "bg-blue-500/10", emoji: "⚡" };
}

export function ScheduleTab({ plan }: { plan: FinalPlan }) {
  const slots = plan.deliverables.schedule.content.slots;
  return (
    <div>
      <ChangeNote text={plan.deliverables.schedule.revision_notes} />
      <p className="mb-4 text-sm text-muted">
        Venue window <b className="text-fg">{plan.window.start}–{plan.window.end}</b> · {slots.length} slots · no overlaps (code-verified)
      </p>
      <ol className="relative space-y-2.5 border-l-2 border-line pl-5 sm:pl-6">
        {slots.map((s, i) => {
          const st = slotStyle(s.activity);
          const mins = toMinutes(s.end) - toMinutes(s.start);
          return (
            <li key={i} className="relative">
              <span className={`absolute -left-[1.62rem] top-4 h-3 w-3 rounded-full ring-4 ring-bg sm:-left-[1.87rem] ${st.bar}`} aria-hidden />
              <div className={`flex overflow-hidden rounded-xl border border-line ${st.bg}`}>
                <div className={`w-1.5 shrink-0 ${st.bar}`} aria-hidden />
                <div className="flex min-w-0 flex-1 flex-col gap-1 p-3 sm:flex-row sm:items-center sm:gap-4">
                  <div className="w-32 shrink-0 tabular-nums">
                    <p className="text-sm font-black">
                      {s.start}–{s.end}
                    </p>
                    <p className="text-[11px] text-muted">{Number.isNaN(mins) ? "" : mins >= 60 ? `${Math.floor(mins / 60)}h${mins % 60 ? ` ${mins % 60}m` : ""}` : `${mins} min`}</p>
                  </div>
                  <p className="min-w-0 flex-1 font-bold">
                    <span aria-hidden>{st.emoji} </span>
                    {s.activity}
                  </p>
                  <span className="w-fit shrink-0 rounded-full border border-line bg-surface px-2.5 py-1 text-xs font-semibold">👤 {s.owner || "Unassigned"}</span>
                </div>
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/* ───────────── Checklist ───────────── */
const PRIORITY_META = {
  high: { label: "High priority", chip: "bg-rose-500/15 text-rose-600 dark:text-rose-300", dot: "bg-rose-500" },
  medium: { label: "Medium priority", chip: "bg-amber-500/15 text-amber-700 dark:text-amber-300", dot: "bg-amber-500" },
  low: { label: "Low priority", chip: "bg-slate-500/15 text-slate-600 dark:text-slate-300", dot: "bg-slate-400" },
} as const;

function dueDays(deadline: string): number {
  const m = /(\d+)/.exec(deadline);
  return m ? Number(m[1]) : 0;
}

export function ChecklistTab({ plan }: { plan: FinalPlan }) {
  const items = plan.deliverables.checklist.content.items;
  const [done, setDone] = useState<Set<number>>(new Set());
  const toggle = useCallback((i: number) => {
    setDone((prev) => {
      const n = new Set(prev);
      if (n.has(i)) n.delete(i);
      else n.add(i);
      return n;
    });
  }, []);
  const pct = items.length ? Math.round((done.size / items.length) * 100) : 0;

  const grouped = useMemo(() => {
    const priorityOrder = ["high", "medium", "low"] as const;
    return priorityOrder.map((p) => {
      const group = items
        .map((it, i) => ({ it, i }))
        .filter(({ it }) => (it.priority.toLowerCase() in PRIORITY_META ? it.priority.toLowerCase() : "medium") === p)
        .sort((a, b) => dueDays(b.it.deadline) - dueDays(a.it.deadline));
      return { priority: p, group };
    }).filter(({ group }) => group.length > 0);
  }, [items]);

  return (
    <div>
      <ChangeNote text={plan.deliverables.checklist.revision_notes} />
      <div className="mb-5">
        <div className="mb-1.5 flex items-center justify-between text-sm font-bold">
          <span>
            {done.size} of {items.length} done
          </span>
          <span>{pct}%</span>
        </div>
        <div className="h-2.5 overflow-hidden rounded-full bg-surface2" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Checklist progress">
          <div className="h-full rounded-full bg-gradient-to-r from-violet-500 to-emerald-500 transition-all" style={{ width: `${pct}%` }} />
        </div>
      </div>
      <div className="space-y-5">
        {grouped.map(({ priority, group }) => {
          const meta = PRIORITY_META[priority];
          return (
            <section key={priority} aria-label={meta.label}>
              <h3 className="mb-2 flex items-center gap-2 text-sm font-extrabold">
                <span className={`h-2.5 w-2.5 rounded-full ${meta.dot}`} aria-hidden /> {meta.label}
                <span className="text-xs font-semibold text-muted">({group.length})</span>
              </h3>
              <ul className="space-y-1.5">
                {group.map(({ it, i }) => {
                  const on = done.has(i);
                  return (
                    <li key={i}>
                      <label className={`flex cursor-pointer items-start gap-3 rounded-xl border border-line p-3 transition hover:border-violet-500/50 ${on ? "bg-emerald-500/[0.07]" : "bg-surface2"}`}>
                        <input type="checkbox" checked={on} onChange={() => toggle(i)} className="mt-1 h-4 w-4 shrink-0 accent-violet-600" />
                        <span className="min-w-0 flex-1">
                          <span className={`block font-semibold ${on ? "text-muted line-through" : ""}`}>{it.task}</span>
                          <span className="mt-1 flex flex-wrap items-center gap-1.5 text-xs">
                            <span className={`rounded-full px-2 py-0.5 font-bold ${meta.chip}`}>⏰ {it.deadline}</span>
                            <span className="rounded-full border border-line bg-surface px-2 py-0.5 font-semibold">👤 {it.owner || "Unassigned"}</span>
                          </span>
                        </span>
                      </label>
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}
