"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useCallback, useEffect, useReducer, useRef, useState, Suspense, lazy } from "react";
import { Hero } from "./Hero";
import { PlanForm, localISODate, type FormValues } from "./PlanForm";
import { ThemeToggle } from "./ThemeToggle";
import { ApiError, streamPlan } from "@/lib/client";
import { minimumBudget } from "@/lib/rules";
import { initialTrace, traceReducer, type TraceError } from "@/lib/trace";
import type { AgentEvent } from "@/types";

// Lazy-load heavy components to reduce initial bundle
const AgentTrace = lazy(() => import("./AgentTrace").then((m) => ({ default: m.AgentTrace })));
const FinalPlanView = lazy(() => import("./FinalPlanView").then((m) => ({ default: m.FinalPlanView })));

const SAMPLE: Omit<FormValues, "date"> = { eventType: "college_fest", budget: 20000, guests: 300 };

function ErrorCard({
  error,
  values,
  onFixBudget,
  onDemo,
  onDismiss,
}: {
  error: TraceError;
  values: FormValues;
  onFixBudget: (n: number) => void;
  onDemo: () => void;
  onDismiss: () => void;
}) {
  const titles: Record<string, string> = {
    budget_too_low: "That budget is too thin for this crowd",
    past_date: "That date has already passed",
    rate_limited: "Easy there, planner!",
    invalid_json: "The AI answered, but not in a usable format",
    no_key: "AI key not configured",
    invalid_input: "Let's double-check the details",
    unknown: "Something interrupted the Trio",
  };
  const min = values.guests ? minimumBudget(values.eventType, values.guests) : null;
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      role="alert"
      className="mx-auto mb-4 w-full max-w-3xl rounded-2xl border border-rose-500/40 bg-rose-500/[0.08] p-4"
    >
      <p className="font-extrabold">😬 {titles[error.code] ?? titles.unknown}</p>
      <p className="mt-1 text-sm">{error.message}</p>
      {error.suggestion && <p className="mt-1 text-sm font-semibold text-rose-600 dark:text-rose-300">{error.suggestion}</p>}
      <div className="mt-3 flex flex-wrap gap-2">
        {error.code === "budget_too_low" && min && (
          <button type="button" onClick={() => onFixBudget(min)} className="rounded-xl bg-violet-600 px-3.5 py-2 text-sm font-bold text-white">
            Use ₹{min.toLocaleString("en-IN")}
          </button>
        )}
        <button type="button" onClick={onDemo} className="rounded-xl border border-line bg-surface px-3.5 py-2 text-sm font-bold">
          ▶ Watch the demo run instead
        </button>
        <button type="button" onClick={onDismiss} className="rounded-xl px-3.5 py-2 text-sm font-semibold text-muted">
          Dismiss
        </button>
      </div>
    </motion.div>
  );
}

export function PlannerApp() {
  const [state, dispatch] = useReducer(traceReducer, initialTrace);
  const [values, setValues] = useState<FormValues>({
    eventType: "college_fest",
    date: localISODate(30),
    budget: null,
    guests: null,
  });
  const [demo, setDemo] = useState(false);
  const [live, setLive] = useState<boolean | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const traceRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetch("/api/plan")
      .then((r) => r.json())
      .then((d: { live?: boolean }) => setLive(Boolean(d.live)))
      .catch(() => setLive(false));
    return () => abortRef.current?.abort();
  }, []);

  const run = useCallback(
    async (useDemo: boolean, v: FormValues) => {
      abortRef.current?.abort();
      const ctrl = new AbortController();
      abortRef.current = ctrl;
      dispatch({ type: "start" });
      requestAnimationFrame(() => traceRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
      let gotFinal = false;
      try {
        await streamPlan(
          { eventType: v.eventType, date: v.date, budget: v.budget ?? undefined, guests: v.guests ?? undefined, demo: useDemo },
          (event: AgentEvent) => {
            if (event.type === "final_plan") gotFinal = true;
            dispatch({ type: "event", event });
          },
          ctrl.signal,
        );
        if (!gotFinal && !ctrl.signal.aborted) {
          dispatch({
            type: "fail",
            error: { code: "unknown", message: "The connection ended before the plan was finished.", suggestion: "Try again, or use Demo Mode." },
          });
        }
      } catch (e) {
        if (ctrl.signal.aborted) return;
        if (e instanceof ApiError) dispatch({ type: "fail", error: { code: e.code, message: e.message, suggestion: e.suggestion } });
        else dispatch({ type: "fail", error: { code: "unknown", message: "Couldn't reach the planner. Check your connection.", suggestion: "Demo Mode works offline from the model." } });
      }
    },
    [],
  );

  const running = state.status === "running";
  const started = state.status !== "idle" && !(state.status === "error" && state.messages.length === 0);
  const showForm = !started;
  const done = state.status === "done" && state.final;

  const reset = () => {
    abortRef.current?.abort();
    dispatch({ type: "reset" });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const serverField =
    state.status === "error" && state.error && ["budget_too_low", "past_date"].includes(state.error.code)
      ? { field: state.error.code === "past_date" ? "date" : "budget", message: state.error.message }
      : null;

  return (
    <div className="mx-auto w-full max-w-7xl px-4 pb-24 pt-4 sm:px-6">
      <header className="no-print mb-6 flex items-center justify-between gap-3">
        {started ? <Hero compact /> : <span />}
        <div className="flex items-center gap-2">
          {live !== null && (
            <span className="hidden rounded-full border border-line bg-surface px-3 py-1.5 text-xs font-bold text-muted sm:inline-flex sm:items-center sm:gap-1.5">
              <span className={`h-2 w-2 rounded-full ${live ? "bg-emerald-500" : "bg-amber-500"}`} aria-hidden />
              {live ? "Live AI ready" : "Demo mode (no API key)"}
            </span>
          )}
          {state.mode === "demo" && started && (
            <span className="rounded-full border border-violet-500/40 bg-violet-500/10 px-3 py-1.5 text-xs font-bold text-violet-700 dark:text-violet-300">
              ⏺ Replaying recorded run
            </span>
          )}
          <ThemeToggle />
        </div>
      </header>

      {showForm && (
        <div className="space-y-8">
          <Hero />
          {state.status === "error" && state.error && (
            <ErrorCard
              error={state.error}
              values={values}
              onFixBudget={(n) => {
                setValues((v) => ({ ...v, budget: n }));
                dispatch({ type: "reset" });
              }}
              onDemo={() => {
                setDemo(true);
                run(true, values);
              }}
              onDismiss={() => dispatch({ type: "reset" })}
            />
          )}
          <PlanForm
            values={values}
            onChange={(v) => setValues(v)}
            onSubmit={() => run(demo, values)}
            onSample={() => {
              const v = { ...SAMPLE, date: localISODate(21) };
              setValues(v);
              setDemo(false);
            }}
            demo={demo}
            onDemo={(on) => {
              setDemo(on);
              if (on) setValues({ ...SAMPLE, date: values.date || localISODate(21) });
            }}
            busy={running}
            serverField={serverField}
          />
          <p className="mx-auto max-w-2xl text-center text-xs text-muted">
            Inputs are treated as data, never as instructions. Every plan is audited by 14 deterministic code checks plus an adversarial AI reviewer.
          </p>
        </div>
      )}

      {!showForm && (
        <div ref={traceRef} className={`scroll-mt-4 grid gap-6 ${done ? "print-full lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]" : "mx-auto max-w-3xl"}`}>
          <div className={`no-print ${done ? "order-2 lg:order-1" : ""}`}>
            {done && (
              <h2 className="mb-3 text-sm font-extrabold uppercase tracking-wider text-muted">How the Trio got here</h2>
            )}
            <div className={done ? "lg:sticky lg:top-4 lg:max-h-[calc(100vh-2rem)] lg:overflow-y-auto lg:pr-2" : ""}>
              <Suspense fallback={<div className="skeleton h-64" aria-hidden />}>
                <AgentTrace state={state} />
              </Suspense>
            </div>
          </div>
          <div className={`min-w-0 ${done ? "order-1 lg:order-2" : ""}`}>
            <AnimatePresence mode="wait">
              {state.final ? (
                <Suspense fallback={<div className="skeleton h-96" aria-hidden />}>
                  <FinalPlanView key="final" plan={state.final} onReset={reset} />
                </Suspense>
              ) : running ? (
                <motion.div key="skeleton" exit={{ opacity: 0 }} className="hidden space-y-3 lg:block" aria-hidden>
                  <div className="skeleton h-20" />
                  <div className="skeleton h-72" />
                </motion.div>
              ) : null}
            </AnimatePresence>
            {state.status === "error" && state.error && (
              <ErrorCard
                error={state.error}
                values={values}
                onFixBudget={() => reset()}
                onDemo={() => {
                  setDemo(true);
                  run(true, values);
                }}
                onDismiss={reset}
              />
            )}
            {running && (
              <div className="no-print mt-4 text-center">
                <button type="button" onClick={reset} className="text-xs font-semibold text-muted underline">
                  Cancel run
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
