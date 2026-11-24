// lib/rateLimit.js — a simple "how many requests has this visitor made lately?" counter.
// Why: Gemini's free tier only allows a limited number of requests per minute/day.
// Without a limit, one person (or a bot) could burn the whole quota for everybody.
//
// LIMITATION (important on Vercel): the counts live in this server instance's memory.
// Vercel runs our code as "serverless functions" — it may start several copies, and
// throws them away when idle. Each copy has its own counts, and they reset on restart.
// So this stops casual abuse but is not bulletproof. A real fix is a shared store
// (e.g. Upstash Redis, which has a free tier) — see "What to learn next".
import "server-only";

const buckets = new Map(); // key -> array of request timestamps (milliseconds)

/** Work out the visitor's IP address from the request headers. */
export function getClientIp(request) {
  // Vercel puts the real visitor IP first in "x-forwarded-for": "visitorIp, proxy1, ...".
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  return request.headers.get("x-real-ip") || "unknown";
}

/**
 * Returns { ok: true } if allowed, or { ok: false, retryAfter: seconds } if over the limit.
 * name: which route ("topics"/"slides"), so each route has its own separate counter.
 */
export function rateLimit(request, name, { limit, windowMs }) {
  const key = `${name}:${getClientIp(request)}`;
  const now = Date.now();

  // Keep only the timestamps that are still inside the time window ("sliding window").
  const recent = (buckets.get(key) || []).filter((t) => now - t < windowMs);

  if (recent.length >= limit) {
    buckets.set(key, recent);
    // Tell the browser how long until the oldest request "expires" from the window.
    return { ok: false, retryAfter: Math.ceil((windowMs - (now - recent[0])) / 1000) };
  }

  recent.push(now);
  buckets.set(key, recent);

  // Housekeeping: stop the Map growing forever if many different IPs visit.
  if (buckets.size > 5000) {
    for (const [k, times] of buckets) {
      if (!times.some((t) => now - t < windowMs)) buckets.delete(k);
    }
  }
  return { ok: true };
}
