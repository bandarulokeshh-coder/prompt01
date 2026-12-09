import type { AgentEvent, ErrorCode, EventInput } from "../types";

export class ApiError extends Error {
  constructor(
    public code: ErrorCode,
    message: string,
    public suggestion?: string,
    public field?: string,
  ) {
    super(message);
  }
}

/** POSTs to /api/plan and parses the Server-Sent-Events stream. */
export async function streamPlan(
  body: Partial<EventInput> & { demo?: boolean },
  onEvent: (e: AgentEvent) => void,
  signal?: AbortSignal,
): Promise<void> {
  const res = await fetch("/api/plan", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });
  if (!res.ok || !res.body) {
    let data: { code?: ErrorCode; message?: string; suggestion?: string; field?: string } = {};
    try {
      data = await res.json();
    } catch {
      /* ignore */
    }
    throw new ApiError(data.code ?? "unknown", data.message ?? "The planner couldn't start. Please try again.", data.suggestion, data.field);
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buf = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += decoder.decode(value, { stream: true });
    let idx: number;
    while ((idx = buf.indexOf("\n\n")) !== -1) {
      const chunk = buf.slice(0, idx);
      buf = buf.slice(idx + 2);
      const line = chunk.split("\n").find((l) => l.startsWith("data: "));
      if (!line) continue;
      try {
        onEvent(JSON.parse(line.slice(6)) as AgentEvent);
      } catch {
        /* skip malformed frame */
      }
    }
  }
}
