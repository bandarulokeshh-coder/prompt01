import type {
  AdvocateReview,
  AgentEvent,
  CheckSummary,
  Contents,
  DeliverableKind,
  Deliverables,
  EventInput,
  FinalPlan,
  History,
  Issue,
  MastermindPlan,
  ReviewRecord,
  WorkhorseResult,
} from "../types";
import { callJSON } from "./llm";
import { runChecks } from "./checks";
import { parseAdvocate, parseMastermind, parseWorkhorse } from "./parsers";
import {
  ADVOCATE_SYSTEM,
  MASTERMIND_SYSTEM,
  WORKHORSE_FIX_ADDENDUM,
  WORKHORSE_SYSTEM,
  eventBlock,
} from "./prompts";
import { EVENT_RULES } from "./rules";

/**
 * THE AGENT LOOP
 * ==============
 *  Mastermind (plan, delegates only)
 *      ↓
 *  Workhorse ×3 in parallel (budget | schedule | checklist)
 *      ↓
 *  Deterministic checks (14, pure code)
 *      ↓
 *  Devil's Advocate (LLM review, treats check failures as confirmed bugs)
 *      ↓ rejected? → route issues back to the relevant Workhorse call(s) only → re-check → re-review
 *  (max 3 rounds, then ship the best version with remaining risks listed)
 */

export const MAX_ROUNDS = 3;
/** Vercel function limit is 60s; stop starting new rounds after this budget. */
const TIME_BUDGET_MS = 50_000;
const MIN_TIME_FOR_FIX_ROUND_MS = 24_000;

type Emit = (e: AgentEvent) => void;
const KINDS: DeliverableKind[] = ["budget", "schedule", "checklist"];

const FIX_HINTS: Record<string, string> = {
  budget_sum: "Adjust line items so they add up EXACTLY to the total. Re-add before answering.",
  budget_matches_input: "Set total to the user's exact budget and rebalance the line items.",
  budget_positive: "Remove or fund any zero/negative line item.",
  budget_contingency: "Add a 'Contingency' line of 5–10% of the total and shrink other lines to compensate.",
  budget_per_guest: "Re-scale line items to a realistic per-guest cost.",
  schedule_valid_times: "Fix invalid or backwards times; use HH:MM 24h with end after start.",
  schedule_no_overlap: "Shift or shorten slots so none overlap (a slot may start when the previous ends).",
  schedule_in_window: "Compress or move slots so everything finishes inside the venue window.",
  schedule_buffers: "Add explicit Setup and Teardown & cleanup slots.",
  schedule_breaks: "Add a meal or break slot.",
  checklist_complete: "Give every item an owner role, a deadline and a high/medium/low priority.",
  checklist_deadlines: 'Use the format "T-7 days".',
  checklist_coverage: "Add checklist items for every missing topic.",
};

/**
 * Fast deep clone using native structuredClone (V8 built-in).
 * Falls back to JSON for non-cloneable values (functions, symbols, etc.).
 */
function clone<T>(v: T): T {
  try {
    return structuredClone(v);
  } catch {
    return JSON.parse(JSON.stringify(v)) as T;
  }
}

function contents(d: Deliverables): Contents {
  return { budget: d.budget.content, schedule: d.schedule.content, checklist: d.checklist.content };
}

/** Turn deterministic check failures into confirmed-bug issues the advocate may have missed. */
function mergeIssues(review: AdvocateReview, checks: CheckSummary): AdvocateReview {
  const covered = new Set(review.issues.map((i) => i.check_id).filter(Boolean));
  const extra: Issue[] = checks.failures
    .filter((f) => !covered.has(f.id))
    .map((f) => ({
      severity: "high" as const,
      deliverable: f.deliverable === "general" ? ("schedule" as const) : f.deliverable,
      where: f.name,
      problem: f.message,
      fix: FIX_HINTS[f.id] ?? "Resolve this automated check failure.",
      check_id: f.id,
      source: "automated" as const,
    }));
  const issues = [...extra, ...review.issues];
  const hasHigh = issues.some((i) => i.severity === "high");
  // The advocate can only approve if code agrees AND nothing high-severity remains.
  const approved = !hasHigh && checks.passed;
  return { ...review, issues, approved, score: approved ? review.score : Math.min(review.score, 6) };
}

function automatedOnlyReview(checks: CheckSummary): AdvocateReview {
  return mergeIssues(
    {
      approved: false,
      score: checks.passed ? 7 : 5,
      issues: [],
      risks: ["The AI reviewer was unavailable, so only the automated checks were applied."],
      verdict: "My crystal ball is offline, but the calculator never lies.",
    },
    checks,
  );
}

export async function runAgentLoop(input: EventInput, emit: Emit): Promise<FinalPlan> {
  const startedAt = Date.now();
  const rule = EVENT_RULES[input.eventType];

  /* 1 ── MASTERMIND ─────────────────────────────────────────────── */
  const plan: MastermindPlan = await callJSON({
    label: "Mastermind",
    system: MASTERMIND_SYSTEM,
    user: `Plan this event.\n${eventBlock(input)}`,
    temperature: 0.5,
    maxTokens: 1800,
    parse: parseMastermind,
  });
  emit({ type: "mastermind_plan", plan });

  /* 2 ── WORKHORSE ×3 in parallel ──────────────────────────────── */
  const history: History = { budget: [], schedule: [], checklist: [] };
  const drafts: Partial<Deliverables> = {};

  async function work<K extends DeliverableKind>(
    kind: K,
    round: number,
    issues: Issue[] = [],
  ): Promise<WorkhorseResult<K>> {
    const mode = issues.length ? "fix" : "draft";
    emit({ type: "workhorse_start", round, deliverable: kind, mode, issueCount: issues.length });
    const steps = plan.steps.filter((s) => s.deliverable === kind);
    const current = drafts[kind];
    const user = [
      mode === "draft" ? `Produce the ${kind.toUpperCase()} deliverable.` : `Fix the ${kind.toUpperCase()} deliverable.`,
      eventBlock(input),
      `<mastermind_steps>\n${JSON.stringify(steps, null, 1)}\n</mastermind_steps>`,
      `<mastermind_risks>\n${JSON.stringify(plan.key_risks)}\n</mastermind_risks>`,
      mode === "fix" && current
        ? `<draft>\n${JSON.stringify(current.content)}\n</draft>\n<issues_to_fix>\n${JSON.stringify(
            issues.map(({ severity, where, problem, fix }) => ({ severity, where, problem, fix })),
            null,
            1,
          )}\n</issues_to_fix>`
        : "",
    ]
      .filter(Boolean)
      .join("\n\n");

    const result = await callJSON<WorkhorseResult<K>>({
      label: `Workhorse/${kind}`,
      system: WORKHORSE_SYSTEM[kind] + (mode === "fix" ? WORKHORSE_FIX_ADDENDUM : ""),
      user,
      temperature: 0.3,
      maxTokens: 3200,
      parse: (raw) => parseWorkhorse(kind, raw),
    });
    const version = history[kind].length + 1;
    (history[kind] as { version: number; round: number; result: WorkhorseResult<K> }[]).push({
      version,
      round,
      result: clone(result),
    });
    (drafts as Record<DeliverableKind, WorkhorseResult>)[kind] = result;
    emit({ type: "workhorse_done", round, deliverable: kind, mode, version, result });
    return result;
  }

  await Promise.all(KINDS.map((k) => work(k, 1)));

  /* 3 ── CHECK → REVIEW → FIX loop ─────────────────────────────── */
  interface Snapshot {
    deliverables: Deliverables;
    checks: CheckSummary;
    review: AdvocateReview;
  }
  const snapshots: Snapshot[] = [];
  const reviews: ReviewRecord[] = [];
  let previousIssues: Issue[] = [];

  for (let round = 1; round <= MAX_ROUNDS; round++) {
    const current = drafts as Deliverables;
    const checks = runChecks(input, contents(current));
    emit({ type: "checks_result", round, result: checks });

    let review: AdvocateReview;
    try {
      const raw = await callJSON({
        label: "Devil's Advocate",
        system: ADVOCATE_SYSTEM,
        user: [
          "Review this plan. Be sceptical.",
          eventBlock(input),
          `<draft>\n${JSON.stringify(
            {
              budget: { ...current.budget.content, assumptions: current.budget.assumptions },
              schedule: { ...current.schedule.content, assumptions: current.schedule.assumptions },
              checklist: { ...current.checklist.content, assumptions: current.checklist.assumptions },
            },
          )}\n</draft>`,
          `<automated_checks>\n${JSON.stringify({
            passed: checks.passed,
            results: checks.results.map((r) => ({ check_id: r.id, name: r.name, passed: r.passed, detail: r.detail })),
          })}\n</automated_checks>`,
          previousIssues.length
            ? `<previous_issues>\n${JSON.stringify(previousIssues.map((i) => ({ where: i.where, problem: i.problem })))}\n</previous_issues>`
            : "",
          `This is review round ${round} of ${MAX_ROUNDS}.`,
        ]
          .filter(Boolean)
          .join("\n\n"),
        temperature: 0.3,
        maxTokens: 2200,
        parse: parseAdvocate,
      });
      review = mergeIssues(raw, checks);
    } catch (e) {
      console.warn("[agents] advocate unavailable, using automated checks only:", e instanceof Error ? e.message : e);
      review = automatedOnlyReview(checks);
    }

    emit({ type: "advocate_review", round, review });
    snapshots.push({ deliverables: clone(current), checks, review });
    reviews.push({ round, checks, review });

    if (review.approved || round === MAX_ROUNDS) break;
    if (Date.now() - startedAt > TIME_BUDGET_MS - MIN_TIME_FOR_FIX_ROUND_MS) break;

    /* 4 ── send issues back to the relevant Workhorse call(s) only ── */
    previousIssues = review.issues;
    emit({ type: "revision_start", round: round + 1, issues: review.issues });
    const targets = KINDS.filter((k) => review.issues.some((i) => i.deliverable === k));
    const settled = await Promise.allSettled(
      targets.map((k) =>
        work(
          k,
          round + 1,
          review.issues.filter((i) => i.deliverable === k),
        ),
      ),
    );
    if (settled.every((s) => s.status === "rejected")) break; // nothing improved; ship what we have
  }

  /* 5 ── SHIP THE BEST VERSION ─────────────────────────────────── */
  const score = (s: Snapshot): number[] => [
    s.review.approved ? 1 : 0,
    -s.checks.failures.length,
    -s.review.issues.filter((i) => i.severity === "high").length,
    s.review.score,
  ];
  let bestIdx = 0;
  snapshots.forEach((s, i) => {
    const a = score(s);
    const b = score(snapshots[bestIdx]);
    for (let k = 0; k < a.length; k++) {
      if (a[k] !== b[k]) {
        if (a[k] > b[k]) bestIdx = i;
        return;
      }
    }
  });
  const best = snapshots[bestIdx];
  const issuesFixed = reviews.slice(0, bestIdx).reduce((n, r) => n + r.review.issues.length, 0);
  const remaining = [
    ...best.review.risks,
    ...best.review.issues.map((i) => `${i.where}: ${i.problem}`),
  ];

  const final: FinalPlan = {
    input,
    mode: "live",
    plan,
    window: rule.window,
    deliverables: best.deliverables,
    history,
    reviews,
    stats: {
      score: best.review.score,
      rounds: reviews.length,
      issuesFixed,
      checksPassed: best.checks.passedCount,
      checksTotal: best.checks.total,
      approved: best.review.approved,
    },
    remainingRisks: remaining,
  };
  emit({ type: "final_plan", plan: final });
  return final;
}
