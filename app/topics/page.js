"use client";
// app/topics/page.js — the page at "/topics?s=<syllabus id>": lists one syllabus's topics.
// The syllabus id is in the URL, so the browser Back button, bookmarks and History all work.

import { Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useHistory } from "@/lib/history";

// useSearchParams() reads the "?s=..." part of the URL. Next.js requires components that use
// it to sit inside <Suspense>, which shows the fallback while the page is being prepared.
export default function TopicsPage() {
  return (
    <Suspense fallback={<Loading text="Loading topics…" />}>
      <Topics />
    </Suspense>
  );
}

function Loading({ text }) {
  return (
    <div className="loading" role="status">
      <span className="spinner" aria-hidden="true" /> {text}
    </div>
  );
}

function Topics() {
  const router = useRouter();
  const syllabusId = useSearchParams().get("s") || "";
  const history = useHistory();

  if (history === null) return <Loading text="Loading topics…" />;

  const syllabus = history.syllabi.find((s) => s.id === syllabusId);
  if (!syllabus) {
    return (
      <>
        <h1>Syllabus not found</h1>
        <p className="lead">
          It may have been deleted, or it was saved in a different browser. Your saved syllabi are
          in History.
        </p>
        <div className="row">
          <Link href="/history" className="btn">Open history</Link>
          <Link href="/" className="btn btn-primary">Upload a syllabus</Link>
        </div>
      </>
    );
  }

  return (
    <>
      <div className="row">
        <button type="button" className="btn" onClick={() => router.back()}>← Back</button>
        <Link href="/history" className="btn">History</Link>
      </div>
      <h1>{syllabus.course || "Your topics"}</h1>
      <p className="lead">
        {syllabus.topics.length} topics found
        {syllabus.fileName ? ` in ${syllabus.fileName}` : ""}. Pick one to watch its lesson.
      </p>

      <ul className="topic-list">
        {syllabus.topics.map((topic, index) => {
          const lesson = syllabus.lessons[topic.title];
          return (
            <li key={topic.title}>
              {/* A link (not a button) so it opens /topic?s=...&t=... and Back returns here. */}
              <Link
                href={`/topic?s=${encodeURIComponent(syllabus.id)}&t=${index}`}
                className="topic-item"
              >
                <span className="topic-title">
                  <span className="topic-number">{index + 1}.</span>
                  {topic.title}
                  {lesson && (
                    <span className="badge">
                      {lesson.lastSlide > 0
                        ? `Saved · slide ${lesson.lastSlide + 1}/${lesson.slides.length}`
                        : "Saved"}
                    </span>
                  )}
                </span>
                {topic.summary && <span className="topic-summary">{topic.summary}</span>}
              </Link>
            </li>
          );
        })}
      </ul>
    </>
  );
}
