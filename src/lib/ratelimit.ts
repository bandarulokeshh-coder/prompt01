/**
 * Tiny in-memory sliding-window rate limiter (per server instance).
 * Good enough to stop accidental/abusive hammering of a paid LLM key on a
 * hackathon deploy; swap for Upstash/Redis if you need cross-instance limits.
 */
const hits = new Map<string, number[]>();

export function rateLimit(key: string, max = 6, windowMs = 10 * 60_000): { ok: boolean; retryAfterSec: number } {
  const now = Date.now();
  const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  if (recent.length >= max) {
    hits.set(key, recent);
    return { ok: false, retryAfterSec: Math.ceil((windowMs - (now - recent[0])) / 1000) };
  }
  recent.push(now);
  hits.set(key, recent);
  // opportunistic cleanup
  if (hits.size > 5000) {
    for (const [k, v] of hits) if (!v.some((t) => now - t < windowMs)) hits.delete(k);
  }
  return { ok: true, retryAfterSec: 0 };
}
