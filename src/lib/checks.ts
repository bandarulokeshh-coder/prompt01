import type {
  CheckFailure,
  CheckResultItem,
  CheckSummary,
  Contents,
  DeliverableKind,
  EventInput,
  Priority,
} from "../types";
import { EVENT_RULES } from "./rules";

/**
 * DETERMINISTIC CHECKS
 * --------------------
 * Pure functions. No LLM. These catch the things language models are famously
 * bad at (arithmetic, time overlaps) so "checks for mistakes" is literally true.
 * Exactly 14 checks run on every review.
 */

export function toMinutes(hhmm: string): number {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  if (!m) return NaN;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 23 || min > 59) return NaN;
  return h * 60 + min;
}

export function inr(n: number): string {
  return "₹" + Math.round(n).toLocaleString("en-IN");
}

const CONTINGENCY_RE = /contingenc|buffer|reserve|emergency|miscellaneous fund/i;
const SETUP_RE = /set-?up|setup|arrival|load-?in|decor/i;
const TEARDOWN_RE = /tear-?down|clean-?up|cleanup|pack-?up|wrap|dismantl|load-?out/i;
const MEAL_RE = /lunch|dinner|meal|food|break|snack|tea|refreshment|cake|feast|buffet/i;
const DEADLINE_RE = /^T\s*[-−]\s*\d+(\s*(d|day|days|h|hr|hrs|hour|hours|w|week|weeks))?$|^(event day|day of event|t-0)$/i;
const PRIORITIES: Priority[] = ["high", "medium", "low"];

const REQUIRED_TOPICS: { id: string; label: string; re: RegExp }[] = [
  { id: "permissions", label: "permissions", re: /permission|permit|noc|licen[cs]e|approval|authori[sz]ation/i },
  { id: "power", label: "power backup", re: /power|generator|backup|electric|ups\b|inverter/i },
  { id: "first_aid", label: "first aid", re: /first.?aid|medical|medic\b|ambulance|doctor|nurse/i },
  { id: "payments", label: "payments", re: /payment|advance|invoice|deposit|payout|settle|cash/i },
  { id: "vendors", label: "vendor confirmation", re: /vendor|supplier|caterer|confirm/i },
  { id: "cleanup", label: "cleanup", re: /clean|teardown|tear-down|dismantl|waste|garbage/i },
];

type Draft = Pick<Contents, "budget" | "schedule" | "checklist">;

interface Outcome {
  ok: boolean;
  detail?: string;
}
const pass = (): Outcome => ({ ok: true });
const fail = (detail: string): Outcome => ({ ok: false, detail });

interface CheckDef {
  id: string;
  name: string;
  deliverable: DeliverableKind | "general";
  run: (input: EventInput, d: Draft, now: Date) => Outcome;
}

function todayISO(now: Date): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function isPastDate(date: string, now: Date = new Date()): boolean {
  return date < todayISO(now);
}

const CHECKS: CheckDef[] = [
  {
    id: "budget_sum",
    name: "Budget line items add up to the total",
    deliverable: "budget",
    run: (_i, d) => {
      const sum = d.budget.items.reduce((s, x) => s + x.amount, 0);
      const diff = sum - d.budget.total;
      if (Math.abs(diff) < 0.01) return pass();
      return fail(
        diff > 0
          ? `Line items add up to ${inr(sum)} but the total is ${inr(d.budget.total)} — over by ${inr(diff)}.`
          : `Line items add up to ${inr(sum)} but the total is ${inr(d.budget.total)} — ${inr(-diff)} is unallocated.`,
      );
    },
  },
  {
    id: "budget_matches_input",
    name: "Budget total equals the budget you entered",
    deliverable: "budget",
    run: (i, d) =>
      Math.abs(d.budget.total - i.budget) < 0.01
        ? pass()
        : fail(`Plan total is ${inr(d.budget.total)} but the stated budget is ${inr(i.budget)}.`),
  },
  {
    id: "budget_positive",
    name: "Every budget amount is positive",
    deliverable: "budget",
    run: (_i, d) => {
      const bad = d.budget.items.filter((x) => !(x.amount > 0));
      return bad.length ? fail(`Zero/negative amounts: ${bad.map((b) => b.category).join(", ")}.`) : pass();
    },
  },
  {
    id: "budget_contingency",
    name: "Contingency of 5–10% is present",
    deliverable: "budget",
    run: (_i, d) => {
      const c = d.budget.items.filter((x) => CONTINGENCY_RE.test(x.category));
      if (!c.length) return fail("No contingency line item. Add a 5–10% buffer for surprises.");
      const amt = c.reduce((s, x) => s + x.amount, 0);
      const pct = d.budget.total > 0 ? amt / d.budget.total : 0;
      if (pct < 0.0495 || pct > 0.1005)
        return fail(`Contingency is ${(pct * 100).toFixed(1)}% (${inr(amt)}); it must be between 5% and 10%.`);
      return pass();
    },
  },
  {
    id: "budget_per_guest",
    name: "Cost per guest is realistic for this event type",
    deliverable: "budget",
    run: (i, d) => {
      const r = EVENT_RULES[i.eventType];
      const pg = d.budget.total / Math.max(1, i.guests);
      if (pg < r.minPerGuest || pg > r.maxPerGuest)
        return fail(
          `${inr(pg)} per guest is outside the sane range for a ${r.label.toLowerCase()} (${inr(r.minPerGuest)}–${inr(r.maxPerGuest)}).`,
        );
      return pass();
    },
  },
  {
    id: "schedule_valid_times",
    name: "Every schedule slot has valid, forward-moving times",
    deliverable: "schedule",
    run: (_i, d) => {
      if (!d.schedule.slots.length) return fail("The schedule is empty.");
      for (const s of d.schedule.slots) {
        const a = toMinutes(s.start);
        const b = toMinutes(s.end);
        if (Number.isNaN(a) || Number.isNaN(b)) return fail(`"${s.activity}" has an invalid time (${s.start}–${s.end}).`);
        if (b <= a) return fail(`"${s.activity}" ends (${s.end}) at or before it starts (${s.start}).`);
      }
      return pass();
    },
  },
  {
    id: "schedule_no_overlap",
    name: "No two schedule slots overlap",
    deliverable: "schedule",
    run: (_i, d) => {
      const slots = d.schedule.slots
        .map((s) => ({ ...s, a: toMinutes(s.start), b: toMinutes(s.end) }))
        .filter((s) => !Number.isNaN(s.a) && !Number.isNaN(s.b))
        .sort((x, y) => x.a - y.a);
      for (let k = 1; k < slots.length; k++) {
        const prev = slots[k - 1];
        const cur = slots[k];
        if (cur.a < prev.b)
          return fail(
            `"${prev.activity}" (${prev.start}–${prev.end}) overlaps "${cur.activity}" (${cur.start}–${cur.end}).`,
          );
      }
      return pass();
    },
  },
  {
    id: "schedule_in_window",
    name: "Schedule ends before the venue window closes",
    deliverable: "schedule",
    run: (i, d) => {
      const w = EVENT_RULES[i.eventType].window;
      const ws = toMinutes(w.start);
      const we = toMinutes(w.end);
      for (const s of d.schedule.slots) {
        const a = toMinutes(s.start);
        const b = toMinutes(s.end);
        if (a < ws) return fail(`"${s.activity}" starts at ${s.start}, before the venue opens at ${w.start}.`);
        if (b > we) return fail(`"${s.activity}" ends at ${s.end}, after the venue window closes at ${w.end}.`);
      }
      return pass();
    },
  },
  {
    id: "schedule_buffers",
    name: "Setup and teardown buffers exist",
    deliverable: "schedule",
    run: (_i, d) => {
      const acts = d.schedule.slots.map((s) => s.activity);
      const miss: string[] = [];
      if (!acts.some((a) => SETUP_RE.test(a))) miss.push("setup");
      if (!acts.some((a) => TEARDOWN_RE.test(a))) miss.push("teardown");
      return miss.length ? fail(`Missing ${miss.join(" and ")} slot.`) : pass();
    },
  },
  {
    id: "schedule_breaks",
    name: "Long events include meal or break slots",
    deliverable: "schedule",
    run: (_i, d) => {
      const times = d.schedule.slots.flatMap((s) => [toMinutes(s.start), toMinutes(s.end)]).filter((n) => !Number.isNaN(n));
      if (!times.length) return pass();
      const span = Math.max(...times) - Math.min(...times);
      if (span >= 300 && !d.schedule.slots.some((s) => MEAL_RE.test(s.activity)))
        return fail(`The day runs ${(span / 60).toFixed(1)}h but has no meal or break slot.`);
      return pass();
    },
  },
  {
    id: "checklist_complete",
    name: "Every checklist item has owner, deadline and priority",
    deliverable: "checklist",
    run: (_i, d) => {
      if (!d.checklist.items.length) return fail("The checklist is empty.");
      const problems: string[] = [];
      for (const it of d.checklist.items) {
        const miss: string[] = [];
        if (!it.owner.trim()) miss.push("owner");
        if (!it.deadline.trim()) miss.push("deadline");
        if (!PRIORITIES.includes(it.priority.toLowerCase() as Priority)) miss.push("priority");
        if (miss.length) problems.push(`"${it.task}" has no ${miss.join("/")}`);
      }
      return problems.length ? fail(problems.slice(0, 3).join("; ") + ".") : pass();
    },
  },
  {
    id: "checklist_deadlines",
    name: "Checklist deadlines use the T-minus format",
    deliverable: "checklist",
    run: (_i, d) => {
      const bad = d.checklist.items.filter((it) => it.deadline.trim() && !DEADLINE_RE.test(it.deadline.trim()));
      return bad.length
        ? fail(`Deadline not in "T-7 days" format: ${bad.slice(0, 3).map((b) => `"${b.deadline}"`).join(", ")}.`)
        : pass();
    },
  },
  {
    id: "checklist_coverage",
    name: "Checklist covers permissions, power, first aid, payments, vendors, cleanup",
    deliverable: "checklist",
    run: (_i, d) => {
      const missing = REQUIRED_TOPICS.filter((t) => !d.checklist.items.some((it) => t.re.test(it.task))).map((t) => t.label);
      return missing.length ? fail(`No checklist item covers: ${missing.join(", ")}.`) : pass();
    },
  },
  {
    id: "date_not_past",
    name: "Event date is not in the past",
    deliverable: "general",
    run: (i, _d, now) => (isPastDate(i.date, now) ? fail(`${i.date} is in the past.`) : pass()),
  },
];

export const CHECK_COUNT = CHECKS.length;

export function runChecks(input: EventInput, draft: Draft, now: Date = new Date()): CheckSummary {
  const results: CheckResultItem[] = [];
  const failures: CheckFailure[] = [];
  for (const c of CHECKS) {
    let out: Outcome;
    try {
      out = c.run(input, draft, now);
    } catch (e) {
      out = fail(`Check crashed: ${e instanceof Error ? e.message : "unknown error"}`);
    }
    results.push({ id: c.id, name: c.name, deliverable: c.deliverable, passed: out.ok, detail: out.detail });
    if (!out.ok) failures.push({ id: c.id, name: c.name, deliverable: c.deliverable, message: out.detail ?? c.name });
  }
  const passedCount = results.filter((r) => r.passed).length;
  return { passed: failures.length === 0, failures, results, total: results.length, passedCount };
}
