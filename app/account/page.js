"use client";
// app/account/page.js — "/account": your profile, rename yourself, log out.
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { LogOut, Shield } from "lucide-react";
import { isAdmin, signOut, updateDisplayName, useAuth } from "@/lib/auth";
import { clearCloudCache } from "@/lib/library";

export default function AccountPage() {
  const auth = useAuth();
  const router = useRouter();
  const [name, setName] = useState(null); // null = not edited yet (show the saved name)
  const [message, setMessage] = useState("");

  if (auth.status !== "ready") {
    return (
      <div className="container app-main">
        <div className="loading" role="status"><span className="spinner" aria-hidden="true" /> Loading…</div>
      </div>
    );
  }
  if (!auth.user) {
    return (
      <div className="container container-narrow app-main">
        <div className="empty">
          <h1 style={{ fontSize: "1.8rem" }}>You&apos;re not logged in.</h1>
          <p>Log in to see your account.</p>
          <Link href="/login" className="btn btn-primary">Log in</Link>
        </div>
      </div>
    );
  }

  const shownName = name ?? auth.profile?.display_name ?? "";

  return (
    <div className="container container-narrow app-main">
      <div className="page-head">
        <h1>Your account</h1>
        <p>{auth.user.email}</p>
      </div>

      <div className="settings-card">
        <div className="settings-row">
          <div>
            <strong>Role</strong>
            <p className="muted">{isAdmin(auth) ? "Admin (master): can manage all users and courses." : "Student"}</p>
          </div>
          {isAdmin(auth) && (
            <Link href="/admin" className="btn btn-sm"><Shield size={16} /> Admin dashboard</Link>
          )}
        </div>

        <form
          className="settings-row"
          onSubmit={async (e) => {
            e.preventDefault();
            setMessage("");
            try {
              await updateDisplayName(shownName);
              setName(null);
              setMessage("Saved.");
            } catch {
              setMessage("Couldn't save your name. Please try again.");
            }
          }}
        >
          <label style={{ flex: 1 }}>
            <strong>Display name</strong>
            <p className="muted" style={{ marginBottom: 8 }}>Shown on courses you share publicly.</p>
            <input className="text-input" maxLength={60} value={shownName} onChange={(e) => setName(e.target.value)} />
          </label>
          <button type="submit" className="btn btn-sm btn-primary" style={{ alignSelf: "flex-end" }}>Save</button>
        </form>
        {message && <p className="muted" role="status" style={{ padding: "0 24px 16px" }}>{message}</p>}
      </div>

      <button
        type="button"
        className="btn"
        style={{ marginTop: 24 }}
        onClick={async () => {
          await signOut();
          clearCloudCache(); // forget this account's courses held in memory (shared computers)
          router.push("/");
        }}
      >
        <LogOut size={17} /> Log out
      </button>
    </div>
  );
}
