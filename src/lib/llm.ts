import OpenAI from "openai";

/**
 * Single gateway for ALL model calls so the provider is swappable.
 * Default: xAI Grok through the OpenAI-compatible SDK.
 * To swap providers, change BASE_URL / env names here — nothing else moves.
 */

const BASE_URL = process.env.LLM_BASE_URL || "https://api.x.ai/v1";
const DEFAULT_MODEL = "grok-4-fast-non-reasoning";

export class LLMError extends Error {
  constructor(
    message: string,
    public code: "no_key" | "invalid_json" | "api_error",
  ) {
    super(message);
  }
}

export function hasApiKey(): boolean {
  return Boolean(process.env.XAI_API_KEY && process.env.XAI_API_KEY.trim());
}

let client: OpenAI | null = null;
function getClient(): OpenAI {
  if (!hasApiKey()) throw new LLMError("XAI_API_KEY is not set", "no_key");
  if (!client) client = new OpenAI({ apiKey: process.env.XAI_API_KEY, baseURL: BASE_URL, maxRetries: 0 });
  return client;
}

/** Remembered after the first rejection so we stop sending response_format. */
let jsonModeUnsupported = false;

/** Strip ```json fences and pull out the outermost JSON object. */
export function extractJSON(text: string): unknown {
  let t = text.trim();
  t = t.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
  const start = t.indexOf("{");
  const end = t.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) throw new LLMError("No JSON object in reply", "invalid_json");
  try {
    return JSON.parse(t.slice(start, end + 1));
  } catch {
    throw new LLMError("Reply was not valid JSON", "invalid_json");
  }
}

export interface CallOptions<T> {
  label: string;
  system: string;
  user: string;
  temperature?: number;
  maxTokens?: number;
  timeoutMs?: number;
  parse: (raw: unknown) => T;
}

function looksLikeJsonModeRejection(e: unknown): boolean {
  const status = (e as { status?: number } | null)?.status;
  const msg = e instanceof Error ? e.message : "";
  return (status === 400 || status === 422) && /response_format|json/i.test(msg);
}

/**
 * Call the model, parse + validate its JSON, retry ONCE on failure
 * (feeding the error back so the model can self-correct).
 */
export async function callJSON<T>(opts: CallOptions<T>): Promise<T> {
  const c = getClient();
  const model = process.env.LLM_MODEL?.trim() || DEFAULT_MODEL;
  let lastError: unknown = null;

  for (let attempt = 0; attempt < 2; attempt++) {
    const user =
      attempt === 0
        ? opts.user
        : `${opts.user}\n\nYour previous reply was rejected: ${
            lastError instanceof Error ? lastError.message : "invalid"
          }. Reply again with ONLY one valid JSON object matching the schema. No markdown, no commentary.`;

    const request = async (useJsonMode: boolean) =>
      c.chat.completions.create(
        {
          model,
          temperature: opts.temperature ?? 0.3,
          max_tokens: opts.maxTokens ?? 3000,
          messages: [
            { role: "system", content: opts.system },
            { role: "user", content: user },
          ],
          ...(useJsonMode ? { response_format: { type: "json_object" as const } } : {}),
        },
        { timeout: opts.timeoutMs ?? 28_000 },
      );

    try {
      let res;
      try {
        res = await request(!jsonModeUnsupported);
      } catch (e) {
        if (!jsonModeUnsupported && looksLikeJsonModeRejection(e)) {
          jsonModeUnsupported = true; // fall back to plain prompting
          res = await request(false);
        } else throw e;
      }
      const text = res.choices[0]?.message?.content ?? "";
      return opts.parse(extractJSON(text));
    } catch (e) {
      lastError = e;
      console.warn(`[llm] ${opts.label} attempt ${attempt + 1} failed:`, e instanceof Error ? e.message : e);
    }
  }
  const msg = lastError instanceof Error ? lastError.message : "unknown error";
  const isJson = lastError instanceof LLMError ? lastError.code === "invalid_json" : /must be|array|object|number|schedule/i.test(msg);
  throw new LLMError(`${opts.label} failed twice: ${msg}`, isJson ? "invalid_json" : "api_error");
}
