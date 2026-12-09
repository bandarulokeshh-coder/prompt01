/**
 * Shared types for The Agent Trio.
 * Used by the server (agents, checks, API) AND the client (reducer, UI).
 */

export type EventType = "college_fest" | "workshop" | "birthday" | "wedding" | "corporate";

export interface EventInput {
  eventType: EventType;
  /** ISO date, YYYY-MM-DD */
  date: string;
  /** Total budget in INR */
  budget: number;
  guests: number;
}

export type DeliverableKind = "schedule" | "budget" | "checklist";
export const DELIVERABLES: DeliverableKind[] = ["budget", "schedule", "checklist"];

export type AgentId = "mastermind" | "workhorse" | "advocate";
export type Severity = "high" | "medium" | "low";

/* ---------- Mastermind ---------- */
export interface PlanStep {
  id: string;
  task: string;
  deliverable: DeliverableKind;
  constraints: string[];
}
export interface MastermindPlan {
  event_summary: string;
  key_risks: string[];
  steps: PlanStep[];
}

/* ---------- Workhorse deliverables ---------- */
export interface BudgetItem {
  category: string;
  amount: number;
  reason: string;
}
export interface BudgetContent {
  total: number;
  items: BudgetItem[];
}
export interface ScheduleSlot {
  /** HH:MM, 24h */
  start: string;
  end: string;
  activity: string;
  owner: string;
}
export interface ScheduleContent {
  slots: ScheduleSlot[];
}
export type Priority = "high" | "medium" | "low";

export interface ChecklistItem {
  task: string;
  owner: string;
  /** e.g. "T-7 days" */
  deadline: string;
  /** high | medium | low (kept as string so checks can flag bad values) */
  priority: Priority;
}
export interface ChecklistContent {
  items: ChecklistItem[];
}

export interface DeliverableContentMap {
  budget: BudgetContent;
  schedule: ScheduleContent;
  checklist: ChecklistContent;
}

export interface WorkhorseResult<K extends DeliverableKind = DeliverableKind> {
  deliverable: K;
  content: DeliverableContentMap[K];
  assumptions: string[];
  revision_notes: string;
}
export type Deliverables = { [K in DeliverableKind]: WorkhorseResult<K> };
export type Contents = DeliverableContentMap;

export interface DeliverableVersion<K extends DeliverableKind = DeliverableKind> {
  version: number;
  round: number;
  result: WorkhorseResult<K>;
}
export type History = { [K in DeliverableKind]: DeliverableVersion<K>[] };

/* ---------- Checks ---------- */
export interface CheckResultItem {
  id: string;
  name: string;
  deliverable: DeliverableKind | "general";
  passed: boolean;
  /** Human readable detail when failed */
  detail?: string;
}
export interface CheckFailure {
  id: string;
  name: string;
  deliverable: DeliverableKind | "general";
  message: string;
}
export interface CheckSummary {
  passed: boolean;
  failures: CheckFailure[];
  results: CheckResultItem[];
  total: number;
  passedCount: number;
}

/* ---------- Devil's Advocate ---------- */
export interface Issue {
  severity: Severity;
  deliverable: DeliverableKind;
  where: string;
  problem: string;
  fix: string;
  /** Present when the issue maps to a deterministic check failure */
  check_id?: string;
  source?: "advocate" | "automated";
}
export interface AdvocateReview {
  approved: boolean;
  score: number;
  issues: Issue[];
  risks: string[];
  /** Short in-character verdict line */
  verdict?: string;
}
export interface ReviewRecord {
  round: number;
  checks: CheckSummary;
  review: AdvocateReview;
}

/* ---------- SSE events ---------- */
export type RunMode = "live" | "demo";

export interface FinalStats {
  score: number;
  rounds: number;
  issuesFixed: number;
  checksPassed: number;
  checksTotal: number;
  approved: boolean;
}
export interface FinalPlan {
  input: EventInput;
  mode: RunMode;
  plan: MastermindPlan;
  window: { start: string; end: string };
  deliverables: Deliverables;
  history: History;
  reviews: ReviewRecord[];
  stats: FinalStats;
  remainingRisks: string[];
}

export type AgentEvent =
  | { type: "meta"; mode: RunMode; reason?: "user" | "no_key" | "llm_failure"; message?: string }
  | { type: "mastermind_plan"; plan: MastermindPlan }
  | { type: "workhorse_start"; round: number; deliverable: DeliverableKind; mode: "draft" | "fix"; issueCount: number }
  | {
      type: "workhorse_done";
      round: number;
      deliverable: DeliverableKind;
      mode: "draft" | "fix";
      version: number;
      result: WorkhorseResult;
    }
  | { type: "checks_result"; round: number; result: CheckSummary }
  | { type: "advocate_review"; round: number; review: AdvocateReview }
  | { type: "revision_start"; round: number; issues: Issue[] }
  | { type: "final_plan"; plan: FinalPlan }
  | { type: "error"; code: ErrorCode; message: string; suggestion?: string };

export type ErrorCode =
  | "budget_too_low"
  | "past_date"
  | "invalid_input"
  | "rate_limited"
  | "invalid_json"
  | "no_key"
  | "unknown";

export interface DemoRun {
  recordedFor: EventInput;
  events: { delay: number; event: AgentEvent }[];
}
