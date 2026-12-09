"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useRef } from "react";
import { AGENTS, DELIVERABLE_EMOJI, DELIVERABLE_LABEL, SEVERITY_STYLE } from "./agents-ui";
import { STAGES, type TraceMessage, type TraceState } from "@/lib/trace";
import { MAX_ROUNDS_UI } from "@/lib/constants";
import { inr } from "@/lib/checks";
import type { AgentId, DeliverableKind, WorkhorseResult } from "@/types";

/* ───────────── Pipeline stepper ───────────── */
function Stepper({ state }: { state: TraceState }) {
  const idx = STAGES.findIndex((s) => s.id === state.stage);
  const done = state.status === "done" && state.stage === "approved";
  return (
    <div className="card sticky top-2 z-20 p-3 backdrop-blur" role="status" aria-live="polite">
      <div className="mb-2 flex items-center justify-between gap-2">
        <p className="text-xs font-bold uppercase tracking-wider text-muted">Agent pipeline</p>
        <span className="rounded-full bg-surface2 px-2.5 py-0.5 text-xs font-bold">
          Round {Math.min(state.round, MAX_ROUNDS_UI)} / {MAX_ROUNDS_UI}
        </span>
      </div>
      <ol className="grid grid-cols-6 gap-1">
        {STAGES.map((s, i) => {
          const active = i === idx && state.status === "running";
          const complete = i < idx || done || (i === idx && s.id === "approved");
          return (
            <li key={s.id} className="min-w-0">
              <div
                className={`h-1.5 rounded-full transition-all ${
                  complete
                    ? s.id === "approved"
                      ? "bg-emerald-500"
                      : "bg-gradient-to-r from-violet-500 to-blue-500"
                    : active
                      ? "animate-pulse bg-violet-400"
                      : "bg-line"
                }`}
              />
              <p
                className={`mt-1.5 truncate text-center text-[10px] font-bold sm:text-xs ${
                  active ? "text-violet-600 dark:text-violet-300" : complete ? "text-fg" : "text-muted"
                }`}
              >
                {s.id === "approved" && complete ? "✓ " : ""}
                {s.label}
              </p>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/* ───────────── Chat primitives ───────────── */
function Avatar({ agent }: { agent: AgentId }) {
  return (
    <span
      className={`grid h-10 w-10 shrink-0 place-items-center rounded-full text-xl ring-2 ${AGENTS[agent].avatar}`}
      aria-hidden
    >
      {AGENTS[agent].emoji}
    </span>
  );
}

function Bubble({ agent, children, tag }: { agent: AgentId; children: React.ReactNode; tag?: string }) {
  const a = AGENTS[agent];
  return (
    <motion.div
      layout="position"
      initial={{ opacity: 0, y: 14, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ type: "spring", stiffness: 380, damping: 30 }}
      className="flex gap-3"
    >
      <Avatar agent={agent} />
      <div className="min-w-0 flex-1">
        <p className="mb-1 flex items-center gap-2 text-xs">
          <span className={`font-extrabold ${a.text}`}>{a.name}</span>
          {tag && <span className="rounded-full bg-surface2 px-2 py-0.5 font-semibold text-muted">{tag}</span>}
        </p>
        <div className={`rounded-2xl rounded-tl-sm border p-3.5 text-sm ${a.bubble}`}>{children}</div>
      </div>
    </motion.div>
  );
}

function Typing({ agent, pending, round, fixing }: { agent: AgentId; pending: DeliverableKind[]; round: number; fixing: boolean }) {
  const text =
    agent === "mastermind"
      ? "is breaking the problem into steps…"
      : agent === "workhorse"
        ? `is ${fixing ? "fixing" : "drafting"} ${pending.length ? pending.map((p) => DELIVERABLE_LABEL[p].toLowerCase()).join(", ") : "the deliverables"}…`
        : round > 1
          ? "is re-checking whether the fixes actually fixed anything…"
          : "is hunting for flaws…";
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex items-center gap-3" aria-live="polite">
      <Avatar agent={agent} />
      <div className={`flex items-center gap-2 rounded-2xl border px-3.5 py-2.5 text-sm ${AGENTS[agent].bubble}`}>
        <span className={`font-bold ${AGENTS[agent].text}`}>{AGENTS[agent].name}</span>
        <span className="text-muted">{text}</span>
        <span className="ml-1 flex gap-1" aria-hidden>
          {[0, 1, 2].map((i) => (
            <span key={i} className={`typing-dot h-1.5 w-1.5 rounded-full ${AGENTS[agent].dot}`} style={{ animationDelay: `${i * 0.15}s` }} />
          ))}
        </span>
      </div>
    </motion.div>
  );
}

/* ───────────── Message renderers ───────────── */
function summarise(r: WorkhorseResult): string {
  if (r.deliverable === "budget") {
    const c = r.content as import("@/types").BudgetContent;
    return `${c.items.length} line items · total ${inr(c.total)}`;
  }
  if (r.deliverable === "schedule") {
    const c = r.content as import("@/types").ScheduleContent;
    return `${c.slots.length} slots · ${c.slots[0]?.start ?? "?"}–${c.slots[c.slots.length - 1]?.end ?? "?"}`;
  }
  const c = r.content as import("@/types").ChecklistContent;
  return `${c.items.length} tasks`;
}

function IssueCard({ issue }: { issue: import("@/types").Issue }) {
  return (
    <li className="rounded-xl border border-rose-500/30 bg-surface p-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className={`rounded-md px-2 py-0.5 text-[11px] font-black uppercase tracking-wide ${SEVERITY_STYLE[issue.severity]}`}>
          {issue.severity}
        </span>
        <span className="rounded-md bg-surface2 px-2 py-0.5 text-[11px] font-bold">
          {DELIVERABLE_EMOJI[issue.deliverable]} {DELIVERABLE_LABEL[issue.deliverable]}
        </span>
        {issue.source === "automated" || issue.check_id ? (
          <span className="rounded-md bg-amber-500/15 px-2 py-0.5 text-[11px] font-bold text-amber-700 dark:text-amber-300">🧮 code-verified bug</span>
        ) : null}
      </div>
      <p className="mt-1.5 font-semibold">{issue.problem}</p>
      <p className="mt-0.5 text-xs text-muted">
        <span className="font-bold">{issue.where}</span> · Fix: {issue.fix}
      </p>
    </li>
  );
}

function Message({ m }: { m: TraceMessage }) {
  switch (m.kind) {
    case "mastermind_plan": {
      const groups: DeliverableKind[] = ["budget", "schedule", "checklist"];
      return (
        <Bubble agent="mastermind" tag="Plan">
          <p className="font-semibold">{m.plan.event_summary}</p>
          <div className="mt-3 grid gap-2 sm:grid-cols-3">
            {groups.map((g) => (
              <div key={g} className="rounded-xl bg-surface p-2.5">
                <p className="text-xs font-extrabold">
                  {DELIVERABLE_EMOJI[g]} {DELIVERABLE_LABEL[g]}
                </p>
                <ul className="mt-1 space-y-1 text-xs text-muted">
                  {m.plan.steps
                    .filter((s) => s.deliverable === g)
                    .map((s) => (
                      <li key={s.id} className="leading-snug">
                        <span className="font-bold text-fg">{s.id}</span> {s.task}
                      </li>
                    ))}
                </ul>
              </div>
            ))}
          </div>
          {m.plan.key_risks.length > 0 && (
            <p className="mt-2.5 text-xs text-muted">
              <span className="font-bold text-fg">Watch out for:</span> {m.plan.key_risks.join(" · ")}
            </p>
          )}
          <p className="mt-2 text-xs italic text-muted">“I only delegate. The Workhorse does the work.”</p>
        </Bubble>
      );
    }
    case "workhorse_done": {
      const fix = m.mode === "fix";
      return (
        <Bubble agent="workhorse" tag={fix ? `Fix · round ${m.round}` : "Draft"}>
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-bold">
              {DELIVERABLE_EMOJI[m.deliverable]} {DELIVERABLE_LABEL[m.deliverable]} {fix ? "fixed" : "drafted"}
            </span>
            <span className="rounded-full bg-surface px-2 py-0.5 text-xs font-bold">v{m.version}</span>
            <span className="text-xs text-muted">{summarise(m.result)}</span>
            {fix && <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-xs font-bold text-emerald-600 dark:text-emerald-300">✓ addressed</span>}
          </div>
          {fix && m.result.revision_notes && <p className="mt-1.5 text-muted">{m.result.revision_notes}</p>}
          {!fix && m.result.assumptions.length > 0 && (
            <p className="mt-1.5 text-xs text-muted">
              <span className="font-bold text-fg">Assuming:</span> {m.result.assumptions.slice(0, 3).join(" · ")}
            </p>
          )}
        </Bubble>
      );
    }
    case "checks": {
      const r = m.result;
      return (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className={`ml-0 rounded-2xl border p-3 text-sm sm:ml-[3.25rem] ${r.passed ? "border-emerald-500/40 bg-emerald-500/[0.07]" : "border-amber-500/50 bg-amber-500/[0.08]"}`}
        >
          <p className="flex flex-wrap items-center gap-2 font-bold">
            <span aria-hidden>🧮</span> Automated checks (plain code, no AI)
            <span className={`rounded-full px-2 py-0.5 text-xs font-black ${r.passed ? "bg-emerald-600 text-white" : "bg-amber-500 text-black"}`}>
              {r.passedCount}/{r.total} passed
            </span>
            <span className="text-xs font-semibold text-muted">round {m.round}</span>
          </p>
          {r.failures.length > 0 && (
            <ul className="mt-2 space-y-1">
              {r.failures.map((f) => (
                <li key={f.id} className="flex gap-2 text-xs">
                  <span className="font-black text-rose-500" aria-hidden>
                    ✗
                  </span>
                  <span>
                    <span className="font-bold">{f.name}:</span> <span className="text-muted">{f.message}</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
          <details className="mt-2">
            <summary className="cursor-pointer text-xs font-semibold text-muted">Show all {r.total} checks</summary>
            <ul className="mt-1.5 grid gap-x-4 gap-y-1 text-xs sm:grid-cols-2">
              {r.results.map((c) => (
                <li key={c.id} className={c.passed ? "text-muted" : "font-semibold"}>
                  <span className={c.passed ? "text-emerald-500" : "text-rose-500"} aria-hidden>
                    {c.passed ? "✓" : "✗"}
                  </span>{" "}
                  {c.name}
                </li>
              ))}
            </ul>
          </details>
        </motion.div>
      );
    }
    case "review": {
      const { review } = m;
      const high = review.issues.filter((i) => i.severity === "high").length;
      return (
        <Bubble agent="advocate" tag={`Review · round ${m.round}`}>
          <div className="flex flex-wrap items-center gap-2">
            {review.approved ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600 px-3 py-1 text-sm font-black text-white">
                <span aria-hidden>✓</span> APPROVED
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-600 px-3 py-1 text-sm font-black text-white">
                <span aria-hidden>✕</span> REJECTED{high ? ` · ${high} high-severity` : ""}
              </span>
            )}
            <span className="rounded-full bg-surface px-2.5 py-1 text-xs font-bold">Score {review.score}/10</span>
          </div>
          {review.verdict && <p className="mt-2 italic">“{review.verdict}”</p>}
          {review.issues.length > 0 && (
            <ul className="mt-3 space-y-2">
              {review.issues.map((i, k) => (
                <IssueCard key={k} issue={i} />
              ))}
            </ul>
          )}
          {review.risks.length > 0 && (
            <p className="mt-2.5 text-xs text-muted">
              <span className="font-bold text-fg">Residual risks:</span> {review.risks.join(" · ")}
            </p>
          )}
        </Bubble>
      );
    }
    case "fixing": {
      const kinds = (["budget", "schedule", "checklist"] as DeliverableKind[])
        .map((k) => ({ k, n: m.issues.filter((i) => i.deliverable === k).length }))
        .filter((x) => x.n > 0);
      return (
        <Bubble agent="workhorse" tag={`Round ${m.round}`}>
          <p className="font-bold">
            🔧 Workhorse fixing {m.issues.length} issue{m.issues.length === 1 ? "" : "s"}…
          </p>
          <p className="mt-1 text-xs text-muted">
            Sent back only where needed: {kinds.map((x) => `${DELIVERABLE_LABEL[x.k]} (${x.n})`).join(" · ")}. Everything else stays untouched.
          </p>
        </Bubble>
      );
    }
  }
}

/* ───────────── Main trace ───────────── */
export function AgentTrace({ state }: { state: TraceState }) {
  const endRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (state.status === "running") endRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [state.messages.length, state.typing, state.status]);

  return (
    <section aria-label="Live agent trace" className="space-y-3">
      <Stepper state={state} />
      {state.notice && (
        <p className="rounded-xl border border-line bg-surface2 px-3 py-2 text-xs text-muted" role="note">
          ℹ️ {state.notice}
        </p>
      )}
      <div className="space-y-4 py-2" aria-live="polite">
        {state.messages.length === 0 && state.typing === null && state.status === "running" && (
          <div className="space-y-3" aria-hidden>
            <div className="skeleton h-16" />
            <div className="skeleton h-24" />
          </div>
        )}
        {state.messages.map((m) => (
          <Message key={m.id} m={m} />
        ))}
        <AnimatePresence>
          {state.typing && (
            <Typing
              key={`typing-${state.typing}`}
              agent={state.typing}
              pending={state.pending}
              round={state.round}
              fixing={state.stage === "fix"}
            />
          )}
        </AnimatePresence>
        <div ref={endRef} />
      </div>
    </section>
  );
}
