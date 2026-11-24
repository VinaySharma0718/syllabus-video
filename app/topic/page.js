"use client";
// app/topic/page.js — the page at "/topic?s=<syllabus id>&t=<topic number>".
// If this lesson is already in your history it plays instantly (no AI call). Otherwise it asks
// our /api/slides route, saves the result to history, then plays it.

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, ArrowRight, RotateCcw } from "lucide-react";
import { WritingDoodle } from "@/components/landing/Doodles";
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
    <div className="container app-main">
      <div className="loading" role="status">
        <span className="spinner" aria-hidden="true" /> {text}
      </div>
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
      <div className="container container-narrow app-main">
        <div className="empty">
          <h1 style={{ fontSize: "1.8rem" }}>We couldn&apos;t find that lesson.</h1>
          <p>It may have been deleted, or it was saved in a different browser.</p>
          <div style={{ display: "flex", gap: 12, justifyContent: "center", flexWrap: "wrap" }}>
            <Link href="/history" className="btn">Open my library</Link>
            <Link href="/upload" className="btn btn-primary">Upload a syllabus</Link>
          </div>
        </div>
      </div>
    );
  }

  const topicsHref = `/topics?s=${encodeURIComponent(syllabus.id)}`;
  const topicHref = (i) => `/topic?s=${encodeURIComponent(syllabus.id)}&t=${i}`;
  const hasPrev = topicIndex > 0;
  const hasNext = topicIndex < syllabus.topics.length - 1;
  const showPlayer = lesson && regenerate === 0;
  const generating = status === "loading" || (!showPlayer && status === "idle");

  return (
    <div className="container app-main" style={{ paddingTop: 28 }}>
      <div className="lesson-top">
        <div>
          <div className="lesson-crumb">
            <button type="button" className="back-link" style={{ margin: 0 }} onClick={() => router.back()}>
              <ArrowLeft size={16} /> Back
            </button>
            <span aria-hidden="true">·</span>
            <Link href={topicsHref}>{syllabus.course || "Course"}</Link>
            <span aria-hidden="true">·</span>
            <span>Topic {topicIndex + 1} of {syllabus.topics.length}</span>
          </div>
          <h1 className="lesson-title">{topic.title}</h1>
        </div>
        <Link href={topicsHref} className="btn btn-sm">All topics</Link>
      </div>

      {generating && (
        <div className="generating" role="status" aria-live="polite">
          <WritingDoodle style={{ width: 200 }} />
          <h2>Sketching your lesson…</h2>
          <p>LUMA is writing the slides, picking drawings and preparing the narration.</p>
          <p style={{ fontSize: "0.9rem" }}>This usually takes 10–30 seconds.</p>
        </div>
      )}

      {status === "error" && (
        <div className="generating">
          <h2>That lesson didn&apos;t come out right.</h2>
          <p className="alert alert-error" role="alert" style={{ maxWidth: 520 }}>{error}</p>
          <button type="button" className="btn btn-primary" onClick={() => setRegenerate((n) => n + 1)}>
            <RotateCcw size={17} /> Try again
          </button>
        </div>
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

      <nav className="topic-nav" aria-label="Topics">
        {hasPrev ? (
          <Link href={topicHref(topicIndex - 1)} className="btn btn-sm"><ArrowLeft size={16} /> Previous topic</Link>
        ) : <span />}
        {showPlayer && status !== "loading" && (
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => {
              if (window.confirm("Replace this saved lesson with a newly generated one?")) {
                setRegenerate((n) => n + 1);
              }
            }}
          >
            <RotateCcw size={16} /> New version
          </button>
        )}
        {hasNext ? (
          <Link href={topicHref(topicIndex + 1)} className="btn btn-sm">Next topic <ArrowRight size={16} /></Link>
        ) : <span />}
      </nav>
    </div>
  );
}
