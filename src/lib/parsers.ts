import type {
  AdvocateReview,
  BudgetContent,
  ChecklistContent,
  DeliverableKind,
  DeliverableContentMap,
  Issue,
  MastermindPlan,
  PlanStep,
  Priority,
  ScheduleContent,
  Severity,
  WorkhorseResult,
} from "../types";

/**
 * Defensive parsers: LLM output is `unknown` until proven otherwise.
 * They coerce harmless quirks (numbers as strings, "9:00 AM") and THROW on
 * structural problems so the caller can retry once.
 */

export class ParseError extends Error {}

type Rec = Record<string, unknown>;
const isRec = (v: unknown): v is Rec => typeof v === "object" && v !== null && !Array.isArray(v);

function str(v: unknown): string {
  if (typeof v === "string") return v.trim();
  if (typeof v === "number" && Number.isFinite(v)) return String(v);
  return "";
}
function num(v: unknown, label: string): number {
  const n = typeof v === "number" ? v : typeof v === "string" ? Number(v.replace(/[₹,\s]/g, "")) : NaN;
  if (!Number.isFinite(n)) throw new ParseError(`${label} must be a number`);
  return n;
}
function strArr(v: unknown): string[] {
  return Array.isArray(v) ? v.map(str).filter(Boolean) : [];
}
function arr(v: unknown, label: string): unknown[] {
  if (!Array.isArray(v) || v.length === 0) throw new ParseError(`${label} must be a non-empty array`);
  return v;
}
function rec(v: unknown, label: string): Rec {
  if (!isRec(v)) throw new ParseError(`${label} must be an object`);
  return v;
}

/** "9:00", "9:00 AM", "21:5" -> "HH:MM"; anything else is returned untouched so the checks flag it. */
export function normTime(v: unknown): string {
  const s = str(v);
  const m = /^(\d{1,2}):(\d{2})\s*(am|pm)?$/i.exec(s);
  if (!m) return s;
  let h = Number(m[1]);
  const ap = m[3]?.toLowerCase();
  if (ap === "pm" && h < 12) h += 12;
  if (ap === "am" && h === 12) h = 0;
  return `${String(h).padStart(2, "0")}:${m[2]}`;
}

function normPriority(v: unknown): Priority {
  const s = str(v).toLowerCase();
  if (!s) return "medium";
  if (/crit|urgent|p0|p1|high/.test(s)) return "high";
  if (/med|normal|p2/.test(s)) return "medium";
  if (/low|p3|optional/.test(s)) return "low";
  return "medium";
}

const DELIVERABLE_SET: DeliverableKind[] = ["schedule", "budget", "checklist"];
function kindOf(v: unknown, label: string): DeliverableKind {
  const s = str(v).toLowerCase();
  const k = DELIVERABLE_SET.find((d) => s.includes(d));
  if (!k) throw new ParseError(`${label} must be schedule|budget|checklist`);
  return k;
}

export function parseMastermind(raw: unknown): MastermindPlan {
  const o = rec(raw, "plan");
  const steps: PlanStep[] = arr(o.steps, "steps").map((s, i) => {
    const r = rec(s, `steps[${i}]`);
    return {
      id: str(r.id) || `S${i + 1}`,
      task: str(r.task),
      deliverable: kindOf(r.deliverable, `steps[${i}].deliverable`),
      constraints: strArr(r.constraints),
    };
  });
  for (const k of DELIVERABLE_SET) {
    if (!steps.some((s) => s.deliverable === k)) throw new ParseError(`no step assigned to ${k}`);
  }
  return { event_summary: str(o.event_summary), key_risks: strArr(o.key_risks), steps };
}

function parseBudget(raw: unknown): BudgetContent {
  const o = rec(raw, "content");
  const items = arr(o.items, "items").map((it, i) => {
    const r = rec(it, `items[${i}]`);
    return { category: str(r.category), amount: num(r.amount, `items[${i}].amount`), reason: str(r.reason) };
  });
  return { total: num(o.total, "total"), items };
}
function parseSchedule(raw: unknown): ScheduleContent {
  const o = rec(raw, "content");
  const slots = arr(o.slots, "slots").map((s, i) => {
    const r = rec(s, `slots[${i}]`);
    return { start: normTime(r.start), end: normTime(r.end), activity: str(r.activity), owner: str(r.owner) };
  });
  return { slots };
}
function parseChecklist(raw: unknown): ChecklistContent {
  const o = rec(raw, "content");
  const items = arr(o.items, "items").map((s, i) => {
    const r = rec(s, `items[${i}]`);
    return {
      task: str(r.task),
      owner: str(r.owner),
      deadline: str(r.deadline),
      priority: normPriority(r.priority),
    };
  });
  return { items };
}

export function parseWorkhorse<K extends DeliverableKind>(kind: K, raw: unknown): WorkhorseResult<K> {
  const o = rec(raw, "result");
  // Some models nest the content under `content`, others put it at the top level.
  const body = isRec(o.content) ? o.content : o;
  let content: DeliverableContentMap[DeliverableKind];
  if (kind === "budget") content = parseBudget(body);
  else if (kind === "schedule") content = parseSchedule(body);
  else content = parseChecklist(body);
  return {
    deliverable: kind,
    // The map is keyed by K, and we chose the parser by K above.
    content: content as DeliverableContentMap[K],
    assumptions: strArr(o.assumptions),
    revision_notes: str(o.revision_notes),
  };
}

function sev(v: unknown): Severity {
  const s = str(v).toLowerCase();
  return s === "high" || s === "low" ? s : "medium";
}

export function parseAdvocate(raw: unknown): AdvocateReview {
  const o = rec(raw, "review");
  const issues: Issue[] = (Array.isArray(o.issues) ? o.issues : []).map((it, i) => {
    const r = rec(it, `issues[${i}]`);
    const checkId = str(r.check_id);
    return {
      severity: sev(r.severity),
      deliverable: kindOf(r.deliverable, `issues[${i}].deliverable`),
      where: str(r.where),
      problem: str(r.problem),
      fix: str(r.fix),
      check_id: checkId || undefined,
      source: "advocate" as const,
    };
  });
  const score = Math.max(0, Math.min(10, Math.round(typeof o.score === "number" ? o.score : Number(o.score) || 0)));
  return {
    approved: o.approved === true,
    score,
    issues,
    risks: strArr(o.risks),
    verdict: str(o.verdict) || undefined,
  };
}
