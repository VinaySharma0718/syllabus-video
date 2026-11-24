// lib/quota.js — the daily allowance, checked on the SERVER before each AI call.
//   • Signed-in users: counted in the database (supabase/quota.sql), per account, per day.
//   • Guests: a smaller allowance per IP address, kept in server memory (best effort — see the
//     note in lib/rateLimit.js about serverless memory).
// Usage is only counted after the AI succeeds, so failed attempts are free.
import "server-only";
import { createClient } from "@supabase/supabase-js";
import { rateLimit } from "./rateLimit";

export const GUEST_LIMITS = { upload: 2, lesson: 5 };
const DAY = 24 * 60 * 60 * 1000;

/** A Supabase client acting AS the person who sent this request (or null for guests). */
export function supabaseForRequest(request) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  const match = (request.headers.get("authorization") || "").match(/^Bearer\s+([A-Za-z0-9._-]{20,4096})$/);
  if (!match) return null;
  return createClient(url, key, {
    global: { headers: { Authorization: `Bearer ${match[1]}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

const NOUN = { upload: ["syllabus upload", "syllabus uploads"], lesson: ["new lesson", "new lessons"] };

/**
 * Checks the allowance for one "upload" or "lesson".
 * Returns { ok: true, commit } — call commit() after the AI succeeds — or { ok: false, message }.
 */
export async function checkQuota(request, kind) {
  const sb = supabaseForRequest(request);
  if (sb) {
    const { data, error } = await sb.rpc("my_quota");
    if (!error && data) {
      const used = kind === "upload" ? data.uploads_used : data.lessons_used;
      const limit = kind === "upload" ? data.uploads_limit : data.lessons_limit;
      if (!data.unlimited && used >= limit) {
        return {
          ok: false,
          message: `You've used today's ${limit} ${NOUN[kind][1]}. Your allowance resets at midnight (UTC). Saved and shared lessons are always free to watch.`,
        };
      }
      return {
        ok: true,
        commit: async () => {
          const { error: e } = await sb.rpc("consume_quota", { kind });
          if (e) console.error("Counting usage failed:", e.message);
        },
      };
    }
    // The allowance table isn't installed yet (quota.sql not run): don't block signed-in users.
    if (error?.code === "PGRST202") {
      console.error("Quota functions missing; run supabase/quota.sql. Allowing request.");
      return { ok: true, commit: async () => {} };
    }
    // Otherwise (e.g. an expired login), fall through to the guest rules.
  }

  const limited = rateLimit(request, `daily-${kind}`, { limit: GUEST_LIMITS[kind], windowMs: DAY });
  if (!limited.ok) {
    return {
      ok: false,
      message: `Guests can make ${GUEST_LIMITS[kind]} ${NOUN[kind][1]} a day. Create a free account for more.`,
    };
  }
  return { ok: true, commit: async () => {} };
}
