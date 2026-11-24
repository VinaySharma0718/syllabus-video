"use client";
// app/history/page.js — "My library" at /history.
// Logged in: the courses in your account (private and public). Guest: this browser's courses.

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, CloudUpload, Globe, Library, Lock, Plus, Trash2 } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { deleteCourse, importLocalCourses, useMyLibrary } from "@/lib/library";
import { accountsEnabled } from "@/lib/supabase";
import { BooksDoodle } from "@/components/landing/Doodles";

// Turns a timestamp into something friendly like "23 Nov 2026, 22:15".
function formatDate(ms) {
  if (!ms) return "";
  return new Date(ms).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

export default function LibraryPage() {
  const auth = useAuth();
  const library = useMyLibrary();
  const router = useRouter();
  const [importing, setImporting] = useState(false);
  const [message, setMessage] = useState("");

  if (library.status === "loading") {
    return (
      <div className="container app-main">
        <div className="loading" role="status">
          <span className="spinner" aria-hidden="true" /> Loading your library…
        </div>
      </div>
    );
  }

  const isAccount = library.mode === "account";
  const courses = library.courses;

  async function onImport() {
    setImporting(true);
    setMessage("");
    try {
      const n = await importLocalCourses(auth);
      setMessage(`Imported ${n} ${n === 1 ? "course" : "courses"} into your account.`);
    } catch (e) {
      console.error(e);
      setMessage("Some courses couldn't be imported. Please try again.");
    } finally {
      setImporting(false);
    }
  }

  async function onDelete(course) {
    // A simple browser "Are you sure?" box, because deleting can't be undone.
    if (!window.confirm(`Delete "${course.course || "this course"}" and its saved lessons? This can't be undone.`)) return;
    try {
      await deleteCourse(course);
    } catch {
      setMessage("Couldn't delete that course. Please try again.");
    }
  }

  return (
    <div className="container container-narrow app-main">
      <button type="button" className="back-link" onClick={() => router.back()}>
        <ArrowLeft size={16} /> Back
      </button>
      <div className="page-head" style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", gap: 16, flexWrap: "wrap" }}>
        <div>
          <h1>My library</h1>
          <p>
            {isAccount
              ? "Saved to your account, available on any device you log in from."
              : "Saved in this browser only. Log in to keep your courses on every device."}
          </p>
        </div>
        <Link href="/upload" className="btn btn-primary">
          <Plus size={18} /> New syllabus
        </Link>
      </div>

      {!isAccount && accountsEnabled && (
        <div className="banner">
          <span>Create a free account to save your courses and progress, and share them with others.</span>
          <Link href="/signup" className="btn btn-sm btn-primary">Sign up</Link>
        </div>
      )}

      {isAccount && library.localCourses.length > 0 && (
        <div className="banner">
          <span>
            <strong>{library.localCourses.length}</strong> {library.localCourses.length === 1 ? "course is" : "courses are"} saved
            in this browser from before you logged in.
          </span>
          <button type="button" className="btn btn-sm btn-primary" onClick={onImport} disabled={importing}>
            <CloudUpload size={16} /> {importing ? "Importing…" : "Import to my account"}
          </button>
        </div>
      )}
      {message && <p className="alert alert-success" role="status">{message}</p>}

      {library.status === "error" ? (
        <p className="alert alert-error" role="alert">Couldn&apos;t load your courses. Please refresh the page.</p>
      ) : courses.length === 0 ? (
        <div className="empty">
          <BooksDoodle style={{ width: 120 }} />
          <h2 style={{ fontSize: "1.4rem", marginTop: 12 }}>Your library is empty.</h2>
          <p>Upload a syllabus and your courses and lessons will appear here.</p>
          <div style={{ display: "flex", gap: 12, justifyContent: "center", flexWrap: "wrap" }}>
            <Link href="/upload" className="btn btn-primary">Upload a syllabus</Link>
            <Link href="/explore" className="btn">Explore shared courses</Link>
          </div>
        </div>
      ) : (
        <ul className="library-list stagger">
          {courses.map((c, i) => (
            <li key={c.id} className="library-row" style={{ "--i": Math.min(i, 10) }}>
              <Link href={`/topics?s=${encodeURIComponent(c.id)}`} className="library-item">
                <span className="library-icon"><Library size={22} /></span>
                <span className="library-text">
                  <strong>{c.course || c.fileName || "Untitled syllabus"}</strong>
                  <span>
                    {c.topics.length} topics · {c.lessonCount} {c.lessonCount === 1 ? "lesson" : "lessons"} · {formatDate(c.createdAt)}
                  </span>
                </span>
                {isAccount && (
                  <span className={`pill-tag ${c.visibility === "public" ? "public" : ""}`}>
                    {c.visibility === "public" ? <><Globe size={12} /> Public</> : <><Lock size={12} /> Private</>}
                  </span>
                )}
              </Link>
              <button type="button" className="btn btn-danger" aria-label={`Delete ${c.course || "this course"}`} onClick={() => onDelete(c)}>
                <Trash2 size={17} /> Delete
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
