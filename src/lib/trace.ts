import type {
  AdvocateReview,
  AgentEvent,
  AgentId,
  CheckSummary,
  DeliverableKind,
  ErrorCode,
  FinalPlan,
  Issue,
  MastermindPlan,
  RunMode,
  WorkhorseResult,
} from "../types";

/** Client-side state machine that turns the SSE event stream into a chat-style trace. */

export type Stage = "idle" | "plan" | "draft" | "check" | "review" | "fix" | "approved";
export const STAGES: { id: Stage; label: string }[] = [
  { id: "plan", label: "Plan" },
  { id: "draft", label: "Draft" },
  { id: "check", label: "Check" },
  { id: "review", label: "Review" },
  { id: "fix", label: "Fix" },
  { id: "approved", label: "Approved" },
];

export type TraceMessage =
  | { id: number; kind: "mastermind_plan"; plan: MastermindPlan }
  | {
      id: number;
      kind: "workhorse_done";
      round: number;
      deliverable: DeliverableKind;
      mode: "draft" | "fix";
      version: number;
      result: WorkhorseResult;
    }
  | { id: number; kind: "checks"; round: number; result: CheckSummary }
  | { id: number; kind: "review"; round: number; review: AdvocateReview }
  | { id: number; kind: "fixing"; round: number; issues: Issue[] };

export interface TraceError {
  code: ErrorCode;
  message: string;
  suggestion?: string;
}

export interface TraceState {
  status: "idle" | "running" | "done" | "error";
  mode: RunMode | null;
  notice: string | null;
  messages: TraceMessage[];
  typing: AgentId | null;
  pending: DeliverableKind[];
  round: number;
  stage: Stage;
  /** highest stage index reached in the current round, for the stepper */
  final: FinalPlan | null;
  error: TraceError | null;
}

export const initialTrace: TraceState = {
  status: "idle",
  mode: null,
  notice: null,
  messages: [],
  typing: null,
  pending: [],
  round: 1,
  stage: "idle",
  final: null,
  error: null,
};

export type TraceAction =
  | { type: "start" }
  | { type: "event"; event: AgentEvent }
  | { type: "fail"; error: TraceError }
  | { type: "reset" };

type Distribute<T> = T extends unknown ? Omit<T, "id"> : never;

function push(s: TraceState, m: Distribute<TraceMessage>): TraceMessage[] {
  return [...s.messages, { ...m, id: s.messages.length + 1 } as TraceMessage];
}

export function traceReducer(s: TraceState, a: TraceAction): TraceState {
  switch (a.type) {
    case "reset":
      return initialTrace;
    case "start":
      return { ...initialTrace, status: "running", stage: "plan", typing: "mastermind" };
    case "fail":
      return { ...s, status: "error", typing: null, error: a.error };
    case "event": {
      const e = a.event;
      switch (e.type) {
        case "meta":
          // A (re)start of the visible run: wipe anything shown so far.
          return {
            ...initialTrace,
            status: "running",
            stage: "plan",
            typing: "mastermind",
            mode: e.mode,
            notice: e.message ?? null,
          };
        case "mastermind_plan":
          return { ...s, messages: push(s, { kind: "mastermind_plan", plan: e.plan }), typing: "workhorse", stage: "draft", round: 1 };
        case "workhorse_start":
          return {
            ...s,
            typing: "workhorse",
            round: e.round,
            stage: e.mode === "fix" ? "fix" : "draft",
            pending: s.pending.includes(e.deliverable) ? s.pending : [...s.pending, e.deliverable],
          };
        case "workhorse_done": {
          const pending = s.pending.filter((p) => p !== e.deliverable);
          return {
            ...s,
            messages: push(s, {
              kind: "workhorse_done",
              round: e.round,
              deliverable: e.deliverable,
              mode: e.mode,
              version: e.version,
              result: e.result,
            }),
            pending,
            typing: pending.length ? "workhorse" : null,
            stage: pending.length ? s.stage : "check",
          };
        }
        case "checks_result":
          return { ...s, messages: push(s, { kind: "checks", round: e.round, result: e.result }), stage: "review", typing: "advocate" };
        case "advocate_review":
          return {
            ...s,
            messages: push(s, { kind: "review", round: e.round, review: e.review }),
            typing: null,
            stage: e.review.approved ? "approved" : "review",
          };
        case "revision_start":
          return {
            ...s,
            messages: push(s, { kind: "fixing", round: e.round, issues: e.issues }),
            round: e.round,
            stage: "fix",
            typing: "workhorse",
          };
        case "final_plan":
          return {
            ...s,
            final: e.plan,
            status: "done",
            typing: null,
            pending: [],
            stage: e.plan.stats.approved ? "approved" : "review",
            mode: e.plan.mode === "demo" ? "demo" : s.mode ?? e.plan.mode,
          };
        case "error":
          return { ...s, status: "error", typing: null, error: { code: e.code, message: e.message, suggestion: e.suggestion } };
      }
      return s;
    }
  }
}
