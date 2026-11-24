"use client";
// components/AuthForm.js — the shared log-in / sign-up form.
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Eye, EyeOff } from "lucide-react";
import { signIn, signUp } from "@/lib/auth";
import { accountsEnabled, friendlyAuthError } from "@/lib/supabase";
import { LogoMark } from "@/components/ui/Logo";

export default function AuthForm({ mode }) {
  const isSignup = mode === "signup";
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function onSubmit(event) {
    event.preventDefault();
    setError("");
    setNotice("");
    if (isSignup && password.length < 8) {
      setError("Please use at least 8 characters for your password.");
      return;
    }
    setBusy(true);
    try {
      if (isSignup) {
        const { needsConfirmation } = await signUp({ email: email.trim(), password, displayName: name.trim() });
        if (needsConfirmation) {
          setNotice("Almost there! Check your email and click the confirmation link, then log in.");
          return;
        }
      } else {
        await signIn({ email: email.trim(), password });
      }
      router.push("/history");
    } catch (e) {
      setError(friendlyAuthError(e));
    } finally {
      setBusy(false);
    }
  }

  if (!accountsEnabled) {
    return (
      <div className="auth-card">
        <h1>Accounts aren&apos;t set up yet</h1>
        <p className="muted">This copy of LUMA has no database connected, so you can use it as a guest.</p>
        <Link href="/upload" className="btn btn-primary" style={{ marginTop: 20 }}>Continue as guest</Link>
      </div>
    );
  }

  return (
    <div className="auth-card">
      <LogoMark className="auth-logo" />
      <h1>{isSignup ? "Create your account" : "Welcome back"}</h1>
      <p className="muted">
        {isSignup
          ? "Save your courses and progress, and use them on any device."
          : "Log in to pick up where you left off."}
      </p>

      <form onSubmit={onSubmit} className="auth-form">
        {isSignup && (
          <label>
            <span>Your name</span>
            <input
              type="text"
              autoComplete="name"
              maxLength={60}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Alex"
            />
          </label>
        )}
        <label>
          <span>Email</span>
          <input
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
          />
        </label>
        <label>
          <span>Password</span>
          <span className="password-field">
            <input
              type={showPassword ? "text" : "password"}
              required
              minLength={isSignup ? 8 : undefined}
              autoComplete={isSignup ? "new-password" : "current-password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={isSignup ? "At least 8 characters" : ""}
            />
            <button
              type="button"
              className="icon-btn"
              aria-label={showPassword ? "Hide password" : "Show password"}
              onClick={() => setShowPassword((s) => !s)}
            >
              {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </span>
        </label>

        {error && <p className="alert alert-error" role="alert">{error}</p>}
        {notice && <p className="alert alert-success" role="status">{notice}</p>}

        <button type="submit" className="btn btn-primary btn-lg" disabled={busy}>
          {busy ? "Please wait…" : isSignup ? "Create account" : "Log in"} {!busy && <ArrowRight size={18} className="arrow" />}
        </button>
      </form>

      <p className="auth-switch">
        {isSignup ? (
          <>Already have an account? <Link href="/login">Log in</Link></>
        ) : (
          <>New to LUMA? <Link href="/signup">Create an account</Link></>
        )}
      </p>
      <p className="auth-guest">
        or <Link href="/upload">continue as a guest</Link> (saved in this browser only)
      </p>
    </div>
  );
}
