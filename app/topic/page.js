"use client";
// app/topic/page.js — the page at "/topic?s=<course id>&t=<topic number>".
// If the lesson is already saved it plays instantly (no AI call). Otherwise it asks our
// /api/slides route, saves the result (browser or account), then plays it.

import { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, ArrowRight, RotateCcw } from "lucide-react";
import { WritingDoodle } from "@/components/landing/Doodles";
import SlidePlayer from "@/components/SlidePlayer";
import StudyTools from "@/components/study/StudyTools";
import { useAuth } from "@/lib/auth";
import {
  authHeaders,
  canEditCourse,
  findReusableLesson,
  hasOwnMaterial,
  refreshQuota,
  saveLesson,
  saveProgress,
  useCourse,
} from "@/lib/library";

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
  const courseId = params.get("s") || "";
  const topicIndex = Number.parseInt(params.get("t") || "", 10);
  return <TopicView key={`${courseId}:${topicIndex}`} courseId={courseId} topicIndex={topicIndex} />;
}

function TopicView({ courseId, topicIndex }) {
  const router = useRouter();
  const auth = useAuth();
  const { status: courseStatus, course } = useCourse(courseId);

  const topic = course && Number.isInteger(topicIndex) ? course.topics[topicIndex] : undefined;
  const savedLesson = topic ? course.lessons[topic.title] : undefined;

  const [status, setStatus] = useState("idle"); // idle | loading | error
  const [error, setError] = useState("");
  const [regenerate, setRegenerate] = useState(0); // bump to ask the AI for a fresh version
  const [unsavedLesson, setUnsavedLesson] = useState(null); // plays, but couldn't be stored
  const [saveNote, setSaveNote] = useState("");

  const lesson = regenerate > 0 ? null : unsavedLesson || savedLesson;
  const needsFetch = courseStatus === "ready" && Boolean(topic) && !lesson;
  const topicTitle = topic?.title;
  const courseName = course?.course || "";

  // The latest course/login, readable inside async code without re-running the effect.
  const latest = useRef({ course, auth });
  useEffect(() => {
    latest.current = { course, auth };
  });

  useEffect(() => {
    if (!needsFetch || !topicTitle) return;
    const controller = new AbortController(); // cancels the request if you leave the page
    /* eslint-disable-next-line react-hooks/set-state-in-effect -- show the loading state as the request starts */
    setStatus("loading");
    setError("");

    // Saves the lesson (browser or account); if it can't be stored, it still plays.
    async function keep(slides, note) {
      let stored = false;
      try {
        stored = await saveLesson(latest.current.course, topicTitle, slides, latest.current.auth);
      } catch (saveError) {
        console.error("Saving the lesson failed:", saveError?.message || saveError);
      }
      if (stored) {
        setUnsavedLesson(null);
        setSaveNote(note || "");
      } else {
        setUnsavedLesson({ slides, savedAt: Date.now(), lastSlide: 0 });
        setSaveNote(
          !latest.current.auth.user
            ? "Log in to save lessons and your progress."
            : canEditCourse(latest.current.course, latest.current.auth)
              ? "This lesson couldn't be saved, but you can still watch it."
              : "This is someone else's shared course: you can watch this lesson, but only its owner can save it."
        );
      }
      setRegenerate(0);
      setStatus("idle");
    }

    (async () => {
      try {
        const { course: c, auth: a } = latest.current;

        // 1) Free: reuse an existing lesson on the same topic (unless you asked for a new version).
        // (Not for courses built from your own files: those lessons should come from YOUR notes.)
        if (regenerate === 0 && !hasOwnMaterial(c)) {
          const reused = await findReusableLesson(topicTitle, c.id);
          if (controller.signal.aborted) return;
          if (reused) {
            await keep(
              reused.slides,
              `We reused an existing lesson on this topic${reused.fromCourse ? ` from “${reused.fromCourse}”` : ""}, so it didn't use your daily allowance.`
            );
            return;
          }
        }

        // 2) Ask the AI. If the NEXT topic has no lesson yet (and we can save it), ask for both
        //    in the same request: the next lesson is then ready instantly, at no extra cost.
        const next = c.topics[topicIndex + 1];
        const canStore = canEditCourse(c, a);
        const topics = [topicTitle];
        if (regenerate === 0 && next && !c.lessons[next.title] && canStore) topics.push(next.title);

        const response = await fetch("/api/slides", {
          method: "POST",
          headers: { "Content-Type": "application/json", ...(await authHeaders()) },
          body: JSON.stringify({ topics, course: courseName, courseId: hasOwnMaterial(c) ? c.id : undefined }),
          signal: controller.signal,
        });
        const data = await response.json().catch(() => ({}));
        const slides = data.lessons?.[0]?.slides || data.slides;
        if (!response.ok || !Array.isArray(slides)) {
          setError(data.error || "Couldn't create this lesson. Please try again.");
          setStatus("error");
          return;
        }
        await keep(slides, "");

        // 3) Save the bonus lesson for the next topic (quietly; it's fine if this fails).
        const bonus = data.lessons?.[1];
        if (bonus && Array.isArray(bonus.slides) && topics[1]) {
          saveLesson(latest.current.course, topics[1], bonus.slides, latest.current.auth).catch((e) =>
            console.error("Saving the next lesson failed:", e?.message || e)
          );
        }
        refreshQuota();
      } catch (err) {
        if (err.name === "AbortError") return;
        setError("Couldn't reach the server. Check your connection and try again.");
        setStatus("error");
      }
    })();

    return () => controller.abort();
  }, [needsFetch, topicTitle, topicIndex, courseName, regenerate]);

  if (courseStatus === "loading") return <Loading text="Loading lesson…" />;

  if (!course || !topic) {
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

  const topicsHref = `/topics?s=${encodeURIComponent(course.id)}`;
  const topicHref = (i) => `/topic?s=${encodeURIComponent(course.id)}&t=${i}`;
  const hasPrev = topicIndex > 0;
  const hasNext = topicIndex < course.topics.length - 1;
  const showPlayer = Boolean(lesson);
  const canRegenerate = Boolean(savedLesson) && !unsavedLesson && canEditCourse(course, auth);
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
            <Link href={topicsHref}>{course.course || "Course"}</Link>
            <span aria-hidden="true">·</span>
            <span>Topic {topicIndex + 1} of {course.topics.length}</span>
          </div>
          <h1 className="lesson-title">{topic.title}</h1>
        </div>
        <Link href={topicsHref} className="btn btn-sm">All topics</Link>
      </div>

      {generating && (
        <div className="generating" role="status" aria-live="polite">
          <WritingDoodle style={{ width: 200 }} />
          <h2>Sketching your lesson…</h2>
          <p>LUMa is writing the slides, picking drawings and preparing the narration.</p>
          <p style={{ fontSize: "0.9rem" }}>This usually takes 15–40 seconds. We also prepare the next topic while we&apos;re at it.</p>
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

      {saveNote && showPlayer && (
        <p className="banner" role="status">
          <span>{saveNote}</span>
          {!auth.user && <Link href="/login" className="btn btn-sm">Log in</Link>}
        </p>
      )}

      {showPlayer && status !== "loading" && (
        <SlidePlayer
          // A new key = a brand-new player (back to the start) for each topic or new version.
          // Keys must be UNIQUE among siblings: the player and the study tools below once shared
          // the same key, which made React duplicate the player ("the video shows 2–3 times").
          key={`player:${course.id}:${topicIndex}:${lesson.savedAt}`}
          slides={lesson.slides}
          initialIndex={lesson.lastSlide}
          // Uses THIS render's course and login directly. (It used to read latest.current, which
          // is filled in by an effect of this page — but React runs the player's effects BEFORE
          // this page's effects, so on a direct page load the course was still undefined there,
          // the call crashed, and the Play button stopped working.)
          onSlideChange={(i) => {
            if (!unsavedLesson) saveProgress(course, topic.title, i, auth);
          }}
        />
      )}

      {showPlayer && status !== "loading" && (
        <StudyTools key={`study:${course.id}:${topicIndex}:${lesson.savedAt}`} course={course} topicTitle={topic.title} lesson={lesson} />
      )}

      <nav className="topic-nav" aria-label="Topics">
        {hasPrev ? (
          <Link href={topicHref(topicIndex - 1)} className="btn btn-sm"><ArrowLeft size={16} /> Previous topic</Link>
        ) : <span />}
        {canRegenerate && status !== "loading" && (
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
