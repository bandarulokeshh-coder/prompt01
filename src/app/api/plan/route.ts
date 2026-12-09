import { runAgentLoop } from "@/lib/agents";
import { DEMO_RUN, futureDate, replayDemo } from "@/lib/demo";
import { hasApiKey, LLMError } from "@/lib/llm";
import { rateLimit } from "@/lib/ratelimit";
import { validateInput } from "@/lib/validate";
import type { AgentEvent, EventInput } from "@/types";

export const runtime = "nodejs";
export const maxDuration = 60;
export const dynamic = "force-dynamic";

const MAX_BODY_BYTES = 2_000;

function jsonError(status: number, code: string, message: string, suggestion?: string, field?: string) {
  return Response.json({ type: "error", code, message, suggestion, field }, { status });
}

/** Lets the UI know whether live AI is configured (never exposes the key). */
export async function GET() {
  return Response.json({ live: hasApiKey() });
}

export async function POST(req: Request) {
  const text = await req.text();
  if (text.length > MAX_BODY_BYTES) return jsonError(413, "invalid_input", "Request too large.");
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return jsonError(400, "invalid_input", "Request body must be JSON.");
  }
  const demoRequested = typeof body === "object" && body !== null && (body as { demo?: unknown }).demo === true;

  let input: EventInput;
  if (demoRequested) {
    // The recording is for a fixed scenario; only the date is taken from the user.
    const d = (body as { date?: unknown }).date;
    const date = typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d) && d >= futureDate(0) ? d : futureDate(30);
    input = { ...DEMO_RUN.recordedFor, date };
  } else {
    const v = validateInput(body);
    if (!v.ok) {
      return jsonError(v.error.code === "past_date" || v.error.code === "budget_too_low" ? 422 : 400, v.error.code, v.error.message, v.error.suggestion, v.error.field);
    }
    input = v.input;
    const ip = (req.headers.get("x-forwarded-for") ?? "local").split(",")[0].trim();
    const rl = rateLimit(ip);
    if (!rl.ok) {
      return jsonError(429, "rate_limited", "You're planning fast! Please wait a moment before the next run.", `Try again in about ${rl.retryAfterSec}s, or switch on Demo Mode.`);
    }
  }

  const encoder = new TextEncoder();
  let closed = false;
  const abort = new AbortController();
  req.signal.addEventListener("abort", () => abort.abort());

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (e: AgentEvent) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(e)}\n\n`));
        } catch {
          closed = true;
        }
      };

      try {
        if (demoRequested) {
          send({ type: "meta", mode: "demo", reason: "user" });
          await replayDemo(send, input.date, abort.signal);
        } else if (!hasApiKey()) {
          send({
            type: "meta",
            mode: "demo",
            reason: "no_key",
            message: "No XAI_API_KEY is configured on the server, so we're replaying a recorded run.",
          });
          await replayDemo(send, input.date, abort.signal);
        } else {
          send({ type: "meta", mode: "live" });
          try {
            await runAgentLoop(input, send);
          } catch (e) {
            console.error("[plan] live run failed, falling back to demo:", e instanceof Error ? e.message : e);
            const invalid = e instanceof LLMError && e.code === "invalid_json";
            send({
              type: "meta",
              mode: "demo",
              reason: "llm_failure",
              message: invalid
                ? "The model returned something we couldn't parse twice, so we're replaying a recorded run."
                : "The AI provider didn't answer reliably, so we're replaying a recorded run.",
            });
            await replayDemo(send, input.date, abort.signal);
          }
        }
      } catch (e) {
        send({ type: "error", code: "unknown", message: e instanceof Error ? e.message : "Something went wrong." });
      } finally {
        closed = true;
        try {
          controller.close();
        } catch {
          /* already closed */
        }
      }
    },
    cancel() {
      closed = true;
      abort.abort();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
