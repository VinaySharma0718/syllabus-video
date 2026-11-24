"use client";
// app/topic/page.js — the page at "/topic?s=<syllabus id>&t=<topic number>".
// If this lesson is already in your history it plays instantly (no AI call). Otherwise it asks
// our /api/slides route, saves the result to history, then plays it.

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import SlidePlayer from "@/components/SlidePlayer";
import { saveLesson, saveProgress, useHistory } from "@/lib/history";

export default function TopicPage() {
  return (
    <Suspense fallback={<Loading text="Loading lesson…" />}>
      <Topic />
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

// Reads the URL, then renders a fresh TopicView for each topic. The "key" makes React throw
// away the old one's state (loading/error) when you jump to another topic.
function Topic() {
  const params = useSearchParams();
  const syllabusId = params.get("s") || "";
  const topicIndex = Number.parseInt(params.get("t") || "", 10);
  return <TopicView key={`${syllabusId}:${topicIndex}`} syllabusId={syllabusId} topicIndex={topicIndex} />;
}

function TopicView({ syllabusId, topicIndex }) {
  const router = useRouter();
  const history = useHistory();

  const syllabus = history?.syllabi.find((s) => s.id === syllabusId);
  const topic = syllabus && Number.isInteger(topicIndex) ? syllabus.topics[topicIndex] : undefined;
  const lesson = topic ? syllabus.lessons[topic.title] : undefined;

  const [status, setStatus] = useState("idle"); // idle | loading | error
  const [error, setError] = useState("");
  const [regenerate, setRegenerate] = useState(0); // bump to ask the AI for a fresh version

  // Fetch a lesson only when we have a topic but no saved lesson (or the user asked for a new one).
  const needsFetch = Boolean(topic) && (!lesson || regenerate > 0);
  const topicTitle = topic?.title;
  const course = syllabus?.course || "";

  useEffect(() => {
    if (!needsFetch || !topicTitle) return;
    const controller = new AbortController(); // cancels the request if you leave the page
    /* eslint-disable-next-line react-hooks/set-state-in-effect -- show the loading state as the request starts */
    setStatus("loading");
    setError("");

    (async () => {
      try {
        const response = await fetch("/api/slides", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ topic: topicTitle, course }),
          signal: controller.signal,
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok || !Array.isArray(data.slides)) {
          setError(data.error || "Couldn't create this lesson. Please try again.");
          setStatus("error");
          return;
        }
        saveLesson(syllabusId, topicTitle, data.slides); // into history → this page redraws with it
        setRegenerate(0);
        setStatus("idle");
      } catch (err) {
        if (err.name === "AbortError") return;
        setError("Couldn't reach the server. Check your connection and try again.");
        setStatus("error");
      }
    })();

    return () => controller.abort();
  }, [needsFetch, topicTitle, course, syllabusId, regenerate]);

  if (history === null) return <Loading text="Loading lesson…" />;

  if (!syllabus || !topic) {
    return (
      <>
        <h1>Lesson not found</h1>
        <p className="lead">It may have been deleted, or it was saved in a different browser.</p>
        <div className="row">
          <Link href="/history" className="btn">Open history</Link>
          <Link href="/" className="btn btn-primary">Upload a syllabus</Link>
        </div>
      </>
    );
  }

  const topicsHref = `/topics?s=${encodeURIComponent(syllabus.id)}`;
  const topicHref = (i) => `/topic?s=${encodeURIComponent(syllabus.id)}&t=${i}`;
  const hasPrev = topicIndex > 0;
  const hasNext = topicIndex < syllabus.topics.length - 1;
  const showPlayer = lesson && regenerate === 0;

  return (
    <>
      <div className="row">
        <button type="button" className="btn" onClick={() => router.back()}>← Back</button>
        <Link href={topicsHref} className="btn">All topics</Link>
      </div>

      <p className="breadcrumb">
        {syllabus.course || "Syllabus"} · Topic {topicIndex + 1} of {syllabus.topics.length}
      </p>
      <h1>{topic.title}</h1>

      {(status === "loading" || (!showPlayer && status === "idle")) && (
        <Loading text="Creating your lesson. This usually takes 10–30 seconds." />
      )}

      {status === "error" && (
        <>
          <p className="alert alert-error" role="alert">{error}</p>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => setRegenerate((n) => n + 1)}
          >
            Try again
          </button>
        </>
      )}

      {showPlayer && status !== "loading" && (
        <SlidePlayer
          // A new key = a brand-new player (back to the start) for each topic or new version.
          key={`${syllabus.id}:${topicIndex}:${lesson.savedAt}`}
          slides={lesson.slides}
          initialIndex={lesson.lastSlide}
          onSlideChange={(i) => saveProgress(syllabus.id, topic.title, i)}
        />
      )}

      <div className="topic-nav">
        {hasPrev ? (
          <Link href={topicHref(topicIndex - 1)} className="btn">← Previous topic</Link>
        ) : <span />}
        {showPlayer && status !== "loading" && (
          <button
            type="button"
            className="btn"
            onClick={() => {
              if (window.confirm("Replace this saved lesson with a newly generated one?")) {
                setRegenerate((n) => n + 1);
              }
            }}
          >
            ↻ New version
          </button>
        )}
        {hasNext ? (
          <Link href={topicHref(topicIndex + 1)} className="btn">Next topic →</Link>
        ) : <span />}
      </div>
    </>
  );
}
