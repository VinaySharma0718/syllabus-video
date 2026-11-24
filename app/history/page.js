"use client";
// app/history/page.js — the page at "/history": every syllabus you've uploaded on this
// browser, how many lessons are saved for each, and buttons to open or delete them.

import Link from "next/link";
import { useRouter } from "next/navigation";
import { clearHistory, deleteSyllabus, useHistory } from "@/lib/history";

// Turns a timestamp into something friendly like "23 Nov 2026, 22:15".
function formatDate(ms) {
  if (!ms) return "";
  return new Date(ms).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

export default function HistoryPage() {
  const history = useHistory();
  const router = useRouter();

  if (history === null) {
    return (
      <div className="loading" role="status">
        <span className="spinner" aria-hidden="true" /> Loading your history…
      </div>
    );
  }

  return (
    <>
      <div className="row">
        <button type="button" className="btn" onClick={() => router.back()}>← Back</button>
        <Link href="/" className="btn">New upload</Link>
      </div>
      <h1>Your history</h1>
      <p className="lead">
        Saved on this device only. Opening a saved lesson uses no AI quota.
      </p>

      {history.syllabi.length === 0 ? (
        <div className="card">
          <p style={{ marginTop: 0 }}>Nothing here yet. Upload a syllabus to get started.</p>
          <Link href="/" className="btn btn-primary">Upload a syllabus</Link>
        </div>
      ) : (
        <>
          <ul className="history-list">
            {history.syllabi.map((s) => {
              const lessonCount = Object.keys(s.lessons).length;
              return (
                <li key={s.id} className="history-row">
                  <Link href={`/topics?s=${encodeURIComponent(s.id)}`} className="history-item">
                    <span className="topic-title">{s.course || s.fileName || "Untitled syllabus"}</span>
                    <span className="topic-summary">
                      {s.topics.length} topics · {lessonCount} {lessonCount === 1 ? "lesson" : "lessons"} saved
                      {s.fileName ? ` · ${s.fileName}` : ""} · {formatDate(s.createdAt)}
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
                    Delete
                  </button>
                </li>
              );
            })}
          </ul>
          <p style={{ marginTop: 24 }}>
            <button
              type="button"
              className="btn btn-danger"
              onClick={() => {
                if (window.confirm("Delete ALL saved syllabi and lessons on this device?")) clearHistory();
              }}
            >
              Clear all history
            </button>
          </p>
        </>
      )}
    </>
  );
}
