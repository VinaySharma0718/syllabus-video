// lib/supabase.js — the ONE place the browser connects to our Supabase database.
// It uses only the PUBLIC "publishable" key (NEXT_PUBLIC_…): that's safe to ship to browsers,
// because the database's Row Level Security rules (supabase/schema.sql) decide what each
// user may read or write. No secret key exists anywhere in this app.
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

/** True when the app is configured for accounts. Without it, LUMA works in guest mode only. */
export const accountsEnabled = Boolean(url && key);

let client = null;
/** The shared client (created on first use, in the browser only). */
export function getSupabase() {
  if (!accountsEnabled || typeof window === "undefined") return null;
  if (!client) {
    client = createClient(url, key, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
    });
  }
  return client;
}

/** Turns Supabase's technical error messages into friendly ones. */
export function friendlyAuthError(error) {
  const msg = String(error?.message || error || "").toLowerCase();
  if (msg.includes("invalid login credentials")) return "That email and password don't match. Please try again.";
  if (msg.includes("already registered") || msg.includes("already been registered")) return "An account with this email already exists. Try logging in.";
  if (msg.includes("password should be") || msg.includes("weak password")) return "Please choose a stronger password (at least 8 characters).";
  if (msg.includes("email not confirmed")) return "Please confirm your email first (check your inbox).";
  if (msg.includes("rate limit") || msg.includes("too many")) return "Too many attempts. Please wait a minute and try again.";
  if (msg.includes("invalid") && msg.includes("email")) return "Please enter a valid email address.";
  if (msg.includes("fetch")) return "Couldn't reach the server. Check your connection.";
  return "Something went wrong. Please try again.";
}
