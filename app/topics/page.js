"use client";
// app/topics/page.js — the page at "/topics": lists the topics found in the syllabus.
// It reads them from sessionStorage (saved by the upload page), so no database is needed.

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";

export default function TopicsPage() {
  const router = useRouter();
  // undefined = "still checking storage", null = "nothing saved", object = the saved data.
  const [syllabus, setSyllabus] = useState(undefined);

  // useEffect runs AFTER the page appears in the browser. sessionStorage only exists in the
  // browser (not on the server), so we must read it here, not while first drawing the page.
  useEffect(() => {
    let saved = null;
    try {
      const parsed = JSON.parse(sessionStorage.getItem("syllabus") || "null");
      // Storage can be edited by hand in DevTools, so check the shape before using it.
      if (parsed && Array.isArray(parsed.topics) && parsed.topics.length > 0) saved = parsed;
    } catch {
      // Broken JSON or storage disabled: behave as if nothing was saved.
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reading browser-only storage once on mount
    setSyllabus(saved);
  }, []);

  function openTopic(topic) {
    // Remember which topic was clicked, plus the course name for extra context.
    sessionStorage.setItem(
      "selectedTopic",
      JSON.stringify({ title: topic.title, course: syllabus.course || "" })
    );
    router.push("/topic");
  }

  if (syllabus === undefined) {
    return (
      <div className="loading" role="status">
        <span className="spinner" aria-hidden="true" /> Loading topics…
      </div>
    );
  }

  if (syllabus === null) {
    return (
      <>
        <h1>No syllabus yet</h1>
        <p className="lead">Upload a syllabus PDF first, and its topics will appear here.</p>
        <Link href="/" className="btn btn-primary">Upload a syllabus</Link>
      </>
    );
  }

  return (
    <>
      <h1>{syllabus.course || "Your topics"}</h1>
      <p className="lead">
        {syllabus.topics.length} topics found
        {syllabus.fileName ? ` in ${syllabus.fileName}` : ""}. Pick one to watch its lesson.
      </p>

      <ul className="topic-list">
        {syllabus.topics.map((topic, index) => (
          // "key" helps React keep track of each item in a list.
          <li key={topic.title}>
            {/* A real <button> so it works with keyboard (Tab + Enter) and screen readers. */}
            <button type="button" className="topic-item" onClick={() => openTopic(topic)}>
              <span className="topic-title">
                <span className="topic-number">{index + 1}.</span>
                {topic.title}
              </span>
              {topic.summary && <span className="topic-summary">{topic.summary}</span>}
            </button>
          </li>
        ))}
      </ul>

      <p style={{ marginTop: 24 }}>
        <Link href="/" className="btn">Upload a different syllabus</Link>
      </p>
    </>
  );
}
