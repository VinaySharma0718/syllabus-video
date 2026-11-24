"use client";
// app/history/page.js — "My library" at /history: every syllabus uploaded in this browser,
// how many lessons are saved for each, and buttons to open or delete them.

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Library, Plus, Trash2 } from "lucide-react";
import { clearHistory, deleteSyllabus, useHistory } from "@/lib/history";
import { BooksDoodle } from "@/components/landing/Doodles";

// Turns a timestamp into something friendly like "23 Nov 2026, 22:15".
function formatDate(ms) {
  if (!ms) return "";
  return new Date(ms).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

export default function LibraryPage() {
  const history = useHistory();
  const router = useRouter();

  if (history === null) {
    return (
      <div className="container app-main">
        <div className="loading" role="status">
          <span className="spinner" aria-hidden="true" /> Loading your library…
        </div>
      </div>
    );
  }

  return (
    <div className="container container-narrow app-main">
      <button type="button" className="back-link" onClick={() => router.back()}>
        <ArrowLeft size={16} /> Back
      </button>
      <div className="page-head" style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", gap: 16, flexWrap: "wrap" }}>
        <div>
          <h1>My library</h1>
          <p>Saved on this device only. Opening a saved lesson uses no AI quota.</p>
        </div>
        <Link href="/upload" className="btn btn-primary">
          <Plus size={18} /> New syllabus
        </Link>
      </div>

      {history.syllabi.length === 0 ? (
        <div className="empty">
          <BooksDoodle style={{ width: 120 }} />
          <h2 style={{ fontSize: "1.4rem", marginTop: 12 }}>Your library is empty.</h2>
          <p>Upload a syllabus and your courses and lessons will appear here.</p>
          <Link href="/upload" className="btn btn-primary">Upload a syllabus</Link>
        </div>
      ) : (
        <>
          <ul className="library-list stagger">
            {history.syllabi.map((s, i) => {
              const lessonCount = Object.keys(s.lessons).length;
              return (
                <li key={s.id} className="library-row" style={{ "--i": Math.min(i, 10) }}>
                  <Link href={`/topics?s=${encodeURIComponent(s.id)}`} className="library-item">
                    <span className="library-icon"><Library size={22} /></span>
                    <span className="library-text">
                      <strong>{s.course || s.fileName || "Untitled syllabus"}</strong>
                      <span>
                        {s.topics.length} topics · {lessonCount} {lessonCount === 1 ? "lesson" : "lessons"} saved
                        {" · "}{formatDate(s.createdAt)}
                      </span>
                    </span>
                  </Link>
                  <button
                    type="button"
                    className="btn btn-danger"
                    aria-label={`Delete ${s.course || "this syllabus"}`}
                    onClick={() => {
                      // A simple browser "Are you sure?" box, because deleting can't be undone.
                      if (window.confirm("Delete this syllabus and its saved lessons?")) deleteSyllabus(s.id);
                    }}
                  >
                    <Trash2 size={17} /> Delete
                  </button>
                </li>
              );
            })}
          </ul>
          <p style={{ marginTop: 28 }}>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              style={{ color: "var(--danger)" }}
              onClick={() => {
                if (window.confirm("Delete ALL saved syllabi and lessons on this device?")) clearHistory();
              }}
            >
              Clear entire library
            </button>
          </p>
        </>
      )}
    </div>
  );
}
