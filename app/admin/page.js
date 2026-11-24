"use client";
// app/admin/page.js — "/admin": the master account's dashboard. Lists every user and every
// course; can change visibility, delete courses and promote/demote admins.
// Security is enforced by the DATABASE (is_admin() checks in supabase/schema.sql) — hiding
// this page from students is just for convenience.
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Globe, Lock, Shield, Trash2 } from "lucide-react";
import { isAdmin, useAuth } from "@/lib/auth";
import { adminListUsers, adminSetRole, deleteCourse, setVisibility, useAllCourses } from "@/lib/library";

const fmt = (iso) => (iso ? new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }) : "—");

export default function AdminPage() {
  const auth = useAuth();
  const admin = isAdmin(auth);
  const [tab, setTab] = useState("users");
  const [users, setUsers] = useState(null);
  const [error, setError] = useState("");
  const courses = useAllCourses(admin);

  const loadUsers = useCallback(async () => {
    try {
      setUsers(await adminListUsers());
    } catch (e) {
      console.error(e);
      setError("Couldn't load users.");
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loading data from the database when the admin opens the page
    if (admin) loadUsers();
  }, [admin, loadUsers]);

  if (auth.status !== "ready") {
    return <div className="container app-main"><div className="loading"><span className="spinner" /> Loading…</div></div>;
  }
  if (!admin) {
    return (
      <div className="container container-narrow app-main">
        <div className="empty">
          <Shield size={36} />
          <h1 style={{ fontSize: "1.8rem", marginTop: 10 }}>Admins only.</h1>
          <p>This page is for the LUMa master account.</p>
          <Link href="/" className="btn">Go home</Link>
        </div>
      </div>
    );
  }

  const publicCount = courses.courses.filter((c) => c.visibility === "public").length;
  const lessonTotal = courses.courses.reduce((n, c) => n + c.lessonCount, 0);

  return (
    <div className="container app-main">
      <div className="page-head">
        <span className="eyebrow"><Shield size={15} /> Admin</span>
        <h1 style={{ marginTop: 12 }}>Dashboard</h1>
      </div>

      <div className="stats">
        <div className="stat"><strong>{users ? users.length : "…"}</strong><span>users</span></div>
        <div className="stat"><strong>{courses.courses.length}</strong><span>courses</span></div>
        <div className="stat"><strong>{publicCount}</strong><span>public courses</span></div>
        <div className="stat"><strong>{lessonTotal}</strong><span>lessons</span></div>
      </div>

      <div className="tabs speed-group" role="group" aria-label="Admin sections" style={{ display: "inline-flex" }}>
        <button type="button" aria-pressed={tab === "users"} onClick={() => setTab("users")}>Users</button>
        <button type="button" aria-pressed={tab === "courses"} onClick={() => setTab("courses")}>Courses</button>
      </div>
      {error && <p className="alert alert-error" role="alert">{error}</p>}

      {tab === "users" ? (
        <div className="table-wrap">
          <table className="admin-table">
            <thead>
              <tr><th>Name</th><th>Email</th><th>Role</th><th>Courses</th><th>Joined</th><th>Last login</th><th></th></tr>
            </thead>
            <tbody>
              {(users || []).map((u) => (
                <tr key={u.id}>
                  <td><strong>{u.display_name || "—"}</strong></td>
                  <td>{u.email}</td>
                  <td><span className={`pill-tag ${u.role === "admin" ? "public" : ""}`}>{u.role === "admin" ? "Master / admin" : "Student"}</span></td>
                  <td>{u.course_count}</td>
                  <td>{fmt(u.created_at)}</td>
                  <td>{fmt(u.last_sign_in_at)}</td>
                  <td>
                    {u.id !== auth.user.id && (
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={async () => {
                          const next = u.role === "admin" ? "student" : "admin";
                          if (!window.confirm(`Make ${u.display_name || u.email} ${next === "admin" ? "an admin" : "a student"}?`)) return;
                          try {
                            await adminSetRole(u.id, next);
                            loadUsers();
                          } catch {
                            setError("Couldn't change that role.");
                          }
                        }}
                      >
                        {u.role === "admin" ? "Make student" : "Make admin"}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!users && <div className="loading" style={{ padding: 16 }}><span className="spinner" /> Loading users…</div>}
        </div>
      ) : (
        <div className="table-wrap">
          <table className="admin-table">
            <thead>
              <tr><th>Course</th><th>Owner</th><th>Topics</th><th>Lessons</th><th>Visibility</th><th>Created</th><th></th></tr>
            </thead>
            <tbody>
              {courses.courses.map((c) => (
                <tr key={c.id}>
                  <td><Link href={`/topics?s=${encodeURIComponent(c.id)}`}><strong>{c.course || "Untitled"}</strong></Link></td>
                  <td>{c.ownerName || "—"}</td>
                  <td>{c.topics.length}</td>
                  <td>{c.lessonCount}</td>
                  <td>
                    <button
                      type="button"
                      className={`pill-tag ${c.visibility === "public" ? "public" : ""}`}
                      style={{ border: 0, cursor: "pointer" }}
                      title="Click to switch"
                      onClick={async () => {
                        try {
                          await setVisibility(c, c.visibility === "public" ? "private" : "public", auth);
                        } catch {
                          setError("Couldn't change visibility.");
                        }
                      }}
                    >
                      {c.visibility === "public" ? <><Globe size={12} /> Public</> : <><Lock size={12} /> Private</>}
                    </button>
                  </td>
                  <td>{fmt(new Date(c.createdAt).toISOString())}</td>
                  <td>
                    <button
                      type="button"
                      className="icon-btn"
                      aria-label={`Delete ${c.course}`}
                      onClick={async () => {
                        if (!window.confirm(`Permanently delete "${c.course}" (owned by ${c.ownerName || "a user"}) and all its lessons?`)) return;
                        try {
                          await deleteCourse(c);
                        } catch {
                          setError("Couldn't delete that course.");
                        }
                      }}
                    >
                      <Trash2 size={17} color="var(--danger)" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {courses.status === "loading" && <div className="loading" style={{ padding: 16 }}><span className="spinner" /> Loading courses…</div>}
        </div>
      )}
    </div>
  );
}
