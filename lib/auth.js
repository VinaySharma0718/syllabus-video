// lib/auth.js — who is logged in? One shared "store" that every component can read with
// useAuth(). It listens to Supabase's login events, so the whole app updates together when
// you log in or out (even in another tab).
import { useSyncExternalStore } from "react";
import { accountsEnabled, getSupabase } from "./supabase";

const SERVER_STATE = Object.freeze({ status: "loading", user: null, profile: null });
let state = SERVER_STATE;
let started = false;
const listeners = new Set();
const emit = () => listeners.forEach((l) => l());

async function applySession(session) {
  const user = session?.user;
  if (!user) {
    state = { status: "ready", user: null, profile: null };
    emit();
    return;
  }
  const sb = getSupabase();
  const { data: profile } = await sb.from("profiles").select("id, display_name, role").eq("id", user.id).maybeSingle();
  state = {
    status: "ready",
    user: { id: user.id, email: user.email },
    profile: profile || { id: user.id, display_name: user.email?.split("@")[0] || "", role: "student" },
  };
  emit();
}

function start() {
  if (started) return;
  started = true;
  const sb = getSupabase();
  if (!sb) {
    state = { status: "ready", user: null, profile: null };
    emit();
    return;
  }
  sb.auth.getSession().then(({ data }) => applySession(data.session));
  // Supabase asks us not to call it directly inside this callback, so we defer with setTimeout.
  sb.auth.onAuthStateChange((event, session) => {
    if (event === "TOKEN_REFRESHED" && state.user?.id === session?.user?.id) return;
    setTimeout(() => applySession(session), 0);
  });
}

function subscribe(listener) {
  listeners.add(listener);
  start();
  return () => listeners.delete(listener);
}

/** { status: "loading" | "ready", user: {id,email} | null, profile: {display_name, role} | null } */
export function useAuth() {
  return useSyncExternalStore(subscribe, () => state, () => SERVER_STATE);
}

export const isAdmin = (auth) => auth?.profile?.role === "admin";

export async function signUp({ email, password, displayName }) {
  const sb = getSupabase();
  const { data, error } = await sb.auth.signUp({
    email,
    password,
    options: { data: { display_name: displayName } },
  });
  if (error) throw error;
  // If "Confirm email" is on in Supabase, there's no session yet until they click the email link.
  return { needsConfirmation: !data.session };
}

export async function signIn({ email, password }) {
  const { error } = await getSupabase().auth.signInWithPassword({ email, password });
  if (error) throw error;
}

export async function signOut() {
  await getSupabase()?.auth.signOut();
}

export async function updateDisplayName(name) {
  const sb = getSupabase();
  const clean = String(name || "").replace(/\s+/g, " ").trim().slice(0, 60);
  const { error } = await sb.from("profiles").update({ display_name: clean }).eq("id", state.user.id);
  if (error) throw error;
  state = { ...state, profile: { ...state.profile, display_name: clean } };
  emit();
}

export { accountsEnabled };
