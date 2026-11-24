"use client";
// app/page.js — the home page at "/": pick a PDF and upload it.
// "use client" (the line above) means this component runs in the BROWSER, because it needs
// clicks, a file picker, and changing state. Without it, it would run only on the server.

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { addSyllabus, useHistory } from "@/lib/history";

const MAX_BYTES = 4 * 1024 * 1024; // keep in sync with the server limit in api/topics/route.js

export default function UploadPage() {
  // React "state": values that, when changed, make React redraw the page.
  const [file, setFile] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const router = useRouter(); // lets us move to another page in code
  const history = useHistory(); // null until the browser has loaded it

  function handleFileChange(event) {
    setError("");
    const chosen = event.target.files?.[0] || null;
    // Quick checks in the browser give instant feedback. The SERVER checks again, because
    // anyone can bypass browser code — browser checks are for convenience, not security.
    if (chosen && chosen.type !== "application/pdf") {
      setError("Please choose a PDF file.");
      setFile(null);
      return;
    }
    if (chosen && chosen.size > MAX_BYTES) {
      setError("That file is larger than 4 MB. Please choose a smaller PDF.");
      setFile(null);
      return;
    }
    setFile(chosen);
  }

  async function handleSubmit(event) {
    event.preventDefault(); // stop the browser's default "reload the page" form behaviour
    if (!file) {
      setError("Please choose a PDF first.");
      return;
    }
    setLoading(true);
    setError("");

    try {
      // FormData packs the file the same way a classic HTML form upload would.
      const body = new FormData();
      body.append("file", file);

      // fetch sends an HTTP request to OUR server (never to Google directly).
      const response = await fetch("/api/topics", { method: "POST", body });
      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        setError(data.error || "Something went wrong. Please try again.");
        return;
      }

      // No database: save it in this browser's history (localStorage), then open it.
      const id = addSyllabus({ course: data.course, topics: data.topics, fileName: file.name });
      router.push(`/topics?s=${encodeURIComponent(id)}`);
    } catch {
      setError("Couldn't reach the server. Check your internet connection and try again.");
    } finally {
      setLoading(false); // runs whether it worked or failed
    }
  }

  return (
    <>
      <h1>Turn your syllabus into narrated lessons</h1>
      <p className="lead">
        Upload a course syllabus (PDF, up to 4 MB). We&apos;ll list its topics, and you can
        pick any topic to watch a short narrated slideshow about it.
      </p>

      <form onSubmit={handleSubmit} className="card">
        <label className="dropzone">
          <strong>Choose your syllabus PDF</strong>
          <input
            type="file"
            accept="application/pdf,.pdf"
            onChange={handleFileChange}
            disabled={loading}
          />
          {file && <span className="file-name">Selected: {file.name}</span>}
        </label>

        <button type="submit" className="btn btn-primary" disabled={!file || loading}>
          {loading ? "Reading your syllabus…" : "Find topics"}
        </button>

        {loading && (
          <div className="loading" role="status">
            <span className="spinner" aria-hidden="true" />
            Extracting topics. This usually takes 5–20 seconds.
          </div>
        )}

        {/* AI/server text is shown as plain text: React escapes it, so it can't run as code. */}
        {error && (
          <p className="alert alert-error" role="alert">
            {error}
          </p>
        )}
      </form>

      {/* Recently uploaded syllabi, so students can jump straight back in. */}
      {history && history.syllabi.length > 0 && (
        <section className="recent">
          <div className="row-between">
            <h2>Continue where you left off</h2>
            <Link href="/history">See all history →</Link>
          </div>
          <ul className="history-list">
            {history.syllabi.slice(0, 3).map((s) => (
              <li key={s.id}>
                <Link href={`/topics?s=${encodeURIComponent(s.id)}`} className="history-item">
                  <span className="topic-title">{s.course || s.fileName || "Untitled syllabus"}</span>
                  <span className="topic-summary">
                    {s.topics.length} topics · {Object.keys(s.lessons).length} lessons saved
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
