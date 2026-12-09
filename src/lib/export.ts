import type { BudgetContent, FinalPlan } from "../types";
import { EVENT_RULES } from "./rules";
import { inr } from "./checks";

export function fmtDate(iso: string): string {
  const d = new Date(iso + "T00:00:00");
  return d.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric" });
}

export function checklistText(plan: FinalPlan): string {
  const items = plan.deliverables.checklist.content.items;
  const order = ["high", "medium", "low"];
  const lines: string[] = [`✅ ${EVENT_RULES[plan.input.eventType].label} checklist · ${fmtDate(plan.input.date)}`];
  for (const p of order) {
    const group = items.filter((i) => i.priority.toLowerCase() === p);
    if (!group.length) continue;
    lines.push("", `${p.toUpperCase()} PRIORITY`);
    for (const i of group) lines.push(`☐ ${i.task} — ${i.owner} (${i.deadline})`);
  }
  return lines.join("\n");
}

export function summaryText(plan: FinalPlan): string {
  const r = EVENT_RULES[plan.input.eventType];
  const b = plan.deliverables.budget.content;
  const top = [...b.items].sort((x, y) => y.amount - x.amount).slice(0, 3);
  const s = plan.stats;
  return [
    `${r.emoji} ${r.label} plan · ${fmtDate(plan.input.date)} · ${plan.input.guests} guests · ${inr(plan.input.budget)}`,
    `Cost per guest: ${inr(b.total / plan.input.guests)}`,
    `Top spends: ${top.map((t) => `${t.category} ${inr(t.amount)}`).join(", ")}`,
    `Schedule: ${plan.deliverables.schedule.content.slots[0]?.start}–${plan.deliverables.schedule.content.slots.at(-1)?.end}, ${plan.deliverables.schedule.content.slots.length} slots`,
    `Checklist: ${plan.deliverables.checklist.content.items.length} tasks`,
    `✔ Verified by Devil's Advocate: ${s.score}/10, ${s.issuesFixed} issues fixed in ${s.rounds} round${s.rounds > 1 ? "s" : ""}, ${s.checksPassed}/${s.checksTotal} automated checks passed.`,
    "Planned by The Agent Trio: Mastermind 🧠 · Workhorse 🛠️ · Devil's Advocate 😈",
  ].join("\n");
}

export function downloadJSON(plan: FinalPlan): void {
  const blob = new Blob([JSON.stringify(plan, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `agent-trio-${plan.input.eventType}-${plan.input.date}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

export interface BudgetDiffRow {
  category: string;
  before: number | null;
  after: number | null;
}

/** Category-level before/after comparison of two budget versions. */
export function budgetDiff(before: BudgetContent, after: BudgetContent): BudgetDiffRow[] {
  const norm = (s: string) => s.toLowerCase().replace(/\(.*?\)/g, "").replace(/[^a-z]/g, "");
  const rows: BudgetDiffRow[] = [];
  const used = new Set<number>();
  for (const a of after.items) {
    const i = before.items.findIndex((b, idx) => !used.has(idx) && norm(b.category) === norm(a.category));
    if (i >= 0) used.add(i);
    rows.push({ category: a.category, before: i >= 0 ? before.items[i].amount : null, after: a.amount });
  }
  before.items.forEach((b, idx) => {
    if (!used.has(idx)) rows.push({ category: b.category, before: b.amount, after: null });
  });
  return rows;
}
