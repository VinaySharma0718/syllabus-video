// lib/requestGuard.js — small checks every API route runs before doing real work.
import "server-only";

/**
 * Blocks requests sent from OTHER websites (cross-site request forgery). Browsers always attach
 * an "Origin" header to cross-site POSTs; if it's there and isn't our own site, refuse.
 * (Tools like curl send no Origin and are still subject to the rate limits and allowances.)
 */
export function isSameOrigin(request) {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  try {
    const host = request.headers.get("x-forwarded-host") || request.headers.get("host");
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

/**
 * Reads a JSON body but stops at `maxBytes`, even if the request didn't say how big it is
 * (so a huge body can't tie up the server). Returns the parsed value, or throws.
 */
export async function readJsonLimited(request, maxBytes) {
  const declared = Number(request.headers.get("content-length") || 0);
  if (declared > maxBytes) throw new Error("too large");
  const reader = request.body?.getReader();
  if (!reader) throw new Error("empty");
  const chunks = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
      reader.cancel().catch(() => {});
      throw new Error("too large");
    }
    chunks.push(value);
  }
  return JSON.parse(Buffer.concat(chunks.map((c) => Buffer.from(c))).toString("utf8"));
}
