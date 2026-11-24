"use client";
// app/topics/page.js — "Your course is ready!": the topics of one course, at /topics?s=<id>.
// The course may live in this browser (guest), in your account, or be someone's public share.

import { Suspense, useState } from "react";
import MindMap, { mindmapFromTopics } from "@/components/MindMap";
import usePrint from "@/components/study/usePrint";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, ArrowRight, BookOpen, CircleCheck, Download, FileText, Globe, LayoutGrid, Lock, Network, Play, User } from "lucide-react";
import { isAdmin, useAuth } from "@/lib/auth";
import { setVisibility, useCourse } from "@/lib/library";
import QuotaNote from "@/components/QuotaNote";

// useSearchParams() reads the "?s=..." part of the URL. Next.js requires components that use
// it to sit inside <Suspense>, which shows the fallback while the page is being prepared.
export default function TopicsPage() {
  return (
    <Suspense fallback={<Loading />}>
      <Topics />
    </Suspense>
  );
}

function Loading() {
  return (
    <div className="container app-main">
      <div className="loading" role="status">
        <span className="spinner" aria-hidden="true" /> Loading your course…
      </div>
    </div>
  );
}

function Topics() {
  const router = useRouter();
  const courseId = useSearchParams().get("s") || "";
  const auth = useAuth();
  const { status, course } = useCourse(courseId);
  const [visError, setVisError] = useState("");
  const [view, setView] = useState("topics"); // topics | map
  const { print, portal } = usePrint();
  const [busy, setBusy] = useState(false);

  if (status === "loading") return <Loading />;

  if (status !== "ready") {
    return (
      <div className="container container-narrow app-main">
        <div className="empty">
          <h1 style={{ fontSize: "1.8rem" }}>We couldn&apos;t find that course.</h1>
          <p>
            It may have been deleted, made private by its owner, or saved in a different browser.
            {!auth.user && " If it's yours, log in to see it."}
          </p>
          <div style={{ display: "flex", gap: 12, justifyContent: "center", flexWrap: "wrap" }}>
            {!auth.user && <Link href="/login" className="btn">Log in</Link>}
            <Link href="/history" className="btn">My library</Link>
            <Link href="/upload" className="btn btn-primary">Upload a syllabus</Link>
          </div>
        </div>
      </div>
    );
  }

  const canManage = course.source === "cloud" && (course.isOwner || isAdmin(auth));
  const savedCount = Object.keys(course.lessons).length;

  async function changeVisibility(v) {
    if (v === course.visibility) return;
    setBusy(true);
    setVisError("");
    try {
      await setVisibility(course, v, auth);
    } catch {
      setVisError("Couldn't change who can see this course. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="container app-main">
      <button type="button" className="back-link" onClick={() => router.back()}>
        <ArrowLeft size={16} /> Back
      </button>

      <div className="page-head">
        {course.isOwner ? (
          <span className="ready-badge"><CircleCheck size={16} /> Your course is ready!</span>
        ) : (
          <span className="pill-tag public"><Globe size={13} /> Shared course</span>
        )}
        <h1 style={{ marginTop: 16 }}>{course.course || "Your course"}</h1>
        <div className="course-meta">
          <span><BookOpen size={16} /> {course.topics.length} topics</span>
          {savedCount > 0 && <span><Play size={15} /> {savedCount} {savedCount === 1 ? "lesson" : "lessons"} ready</span>}
          {course.fileName && course.isOwner && <span><FileText size={16} /> {course.fileName}</span>}
          {!course.isOwner && course.ownerName && <span><User size={16} /> Shared by {course.ownerName}</span>}
          {course.source === "local" && <span><Lock size={15} /> Saved in this browser</span>}
          <QuotaNote kind="lesson" />
        </div>

        {canManage && (
          <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap", marginTop: 18 }}>
            <span className="muted" style={{ fontSize: "0.92rem" }}>Who can see this course?</span>
            <div className="visibility-toggle" role="group" aria-label="Who can see this course">
              <button type="button" aria-pressed={course.visibility === "private"} disabled={busy} onClick={() => changeVisibility("private")}>
                <Lock size={14} /> Just me
              </button>
              <button type="button" aria-pressed={course.visibility === "public"} disabled={busy} onClick={() => changeVisibility("public")}>
                <Globe size={14} /> Everyone
              </button>
            </div>
          </div>
        )}
        {visError && <p className="alert alert-error" role="alert">{visError}</p>}

        <p>
          {course.kind === "resources"
            ? "Built from your own materials. Pick a topic for a narrated whiteboard lesson written from your notes."
            : "Pick a topic and LUMa will create a narrated whiteboard lesson for it."}
        </p>
      </div>

      <div className="view-toggle">
        <div className="speed-group" role="group" aria-label="View">
          <button type="button" aria-pressed={view === "topics"} onClick={() => setView("topics")}><LayoutGrid size={15} /> Topics</button>
          <button type="button" aria-pressed={view === "map"} onClick={() => setView("map")}><Network size={15} /> Mind map</button>
        </div>
        {view === "map" && (
          <button
            type="button"
            className="btn btn-sm"
            onClick={() =>
              print(
                <div className="mindmap-print">
                  <h2>{course.course}</h2>
                  <MindMap map={course.mindmap || mindmapFromTopics(course.course, course.topics)} className="static" />
                </div>
              )
            }
          >
            <Download size={16} /> Download PDF
          </button>
        )}
      </div>

      {view === "map" && (
        <div className="mindmap-frame">
          <MindMap map={course.mindmap || mindmapFromTopics(course.course, course.topics)} />
        </div>
      )}
      {portal}

      <ul className="topic-grid stagger" hidden={view !== "topics"}>
        {course.topics.map((topic, index) => {
          const lesson = course.lessons[topic.title];
          const progressText =
            lesson && lesson.lastSlide > 0 ? `Slide ${lesson.lastSlide + 1}/${lesson.slides.length}` : "Ready";
          return (
            <li key={topic.title} style={{ "--i": Math.min(index, 12) }}>
              <Link href={`/topic?s=${encodeURIComponent(course.id)}&t=${index}`} className="topic-card">
                <div className="topic-card-top">
                  <span className="topic-num">{String(index + 1).padStart(2, "0")}</span>
                  {lesson && <span className="badge"><CircleCheck size={13} /> {progressText}</span>}
                </div>
                <h3>{topic.title}</h3>
                {topic.summary && <p>{topic.summary}</p>}
                <span className="topic-cta">
                  {/* Styled like a button, but it's part of the card link (one click target). */}
                  <span className="pill">
                    {lesson ? (lesson.lastSlide > 0 ? "Continue lesson" : "Watch lesson") : "Generate lesson"}
                    <ArrowRight size={16} />
                  </span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
