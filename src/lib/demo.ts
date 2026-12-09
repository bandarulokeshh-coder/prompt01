import demoJson from "./demo-run.json";
import type { AgentEvent, DemoRun } from "../types";

/** Pre-recorded run: College Fest · 300 guests · ₹20,000 (round 1 rejected, round 2 approved). */
export const DEMO_RUN = demoJson as unknown as DemoRun;

const sleep = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve) => {
    if (signal?.aborted) return resolve();
    const t = setTimeout(resolve, ms);
    signal?.addEventListener("abort", () => {
      clearTimeout(t);
      resolve();
    });
  });

export function futureDate(days = 30): string {
  const d = new Date(Date.now() + days * 86_400_000);
  return d.toISOString().slice(0, 10);
}

/** Replays the recording with its realistic delays, through the same event channel as a live run. */
export async function replayDemo(emit: (e: AgentEvent) => void, date: string, signal?: AbortSignal): Promise<void> {
  for (const { delay, event } of DEMO_RUN.events) {
    await sleep(delay, signal);
    if (signal?.aborted) return;
    if (event.type === "final_plan") {
      // keep the recorded event date from going stale
      emit({ type: "final_plan", plan: { ...event.plan, input: { ...event.plan.input, date } } });
    } else {
      emit(event);
    }
  }
}
