"use client";
// app/topics/page.js — "Your course is ready!": the topics of one course, at /topics?s=<id>.
// The course may live in this browser (guest), in your account, or be someone's public share.

import { Suspense, useState } from "react";
import MindMap, { MindMapOutline, mindmapFromTopics } from "@/components/MindMap";
import usePrint from "@/components/study/usePrint";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, ArrowRight, BookOpen, CircleCheck, Download, FileText, Globe, LayoutGrid, Lock, Network, Play, Sparkles, User } from "lucide-react";
import { isAdmin, useAuth } from "@/lib/auth";
import { authHeaders, hasOwnMaterial, refreshQuota, saveMindmap, setVisibility, useCourse } from "@/lib/library";
import { youTubeId } from "@/lib/youtube";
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
  const [mapStatus, setMapStatus] = useState("idle");
  const [mapError, setMapError] = useState("");
  const [mapNote, setMapNote] = useState("");
  const [unsavedMap, setUnsavedMap] = useState(null); // made, but couldn't be stored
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

  // The map to show: a new unsaved one, the saved detailed one, or a quick map from the topics.
  const detailed = unsavedMap || course.mindmap;
  const map = detailed
    ? { data: detailed, isDetailed: true, key: unsavedMap ? "unsaved" : "saved" }
    : { data: mindmapFromTopics(course.course, course.topics), isDetailed: false, key: "quick" };

  async function makeDetailedMap() {
    setMapStatus("loading");
    setMapError("");
    setMapNote("");
    try {
      const response = await fetch("/api/mindmap", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(await authHeaders()) },
        body: JSON.stringify({
          course: course.course,
          topics: course.topics,
          courseId: hasOwnMaterial(course) ? course.id : undefined,
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.mindmap) {
        setMapError(data.error || "Couldn't make the mind map. Please try again.");
        setMapStatus("error");
        return;
      }
      let stored = false;
      try {
        stored = await saveMindmap(course, data.mindmap, auth);
      } catch (e) {
        console.error("Saving the mind map failed:", e?.message || e);
      }
      if (stored) setUnsavedMap(null);
      else {
        setUnsavedMap(data.mindmap);
        setMapNote(auth.user ? "Only the course owner can save a mind map to this course, but you can explore it now." : "Log in to save mind maps to your courses.");
      }
      refreshQuota();
      setMapStatus("idle");
    } catch {
      setMapError("Couldn't reach the server. Check your connection and try again.");
      setMapStatus("error");
    }
  }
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
          {course.kind === "video"
            ? "Built from a video. Pick a topic for a narrated whiteboard lesson written from what the video teaches."
            : course.kind === "resources"
              ? "Built from your own materials. Pick a topic for a narrated whiteboard lesson written from your notes."
              : "Pick a topic and LUMa will create a narrated whiteboard lesson for it."}
        </p>
      </div>

      {youTubeId(course.sourceUrl) && (
        <details className="source-video">
          <summary>Watch the original video</summary>
          {/* youtube-nocookie: YouTube's privacy-enhanced player (no tracking cookies until play). */}
          <div className="video-frame">
            <iframe
              src={`https://www.youtube-nocookie.com/embed/${youTubeId(course.sourceUrl)}`}
              title="Original video"
              loading="lazy"
              referrerPolicy="strict-origin-when-cross-origin"
              allow="encrypted-media; picture-in-picture"
              allowFullScreen
            />
          </div>
        </details>
      )}

      <div className="view-toggle">
        <div className="speed-group" role="group" aria-label="View">
          <button type="button" aria-pressed={view === "topics"} onClick={() => setView("topics")}><LayoutGrid size={15} /> Topics</button>
          <button type="button" aria-pressed={view === "map"} onClick={() => setView("map")}><Network size={15} /> Mind map</button>
        </div>
        {view === "map" && (
          <div className="mm-actions">
            <button type="button" className="btn btn-sm" onClick={makeDetailedMap} disabled={mapStatus === "loading"}>
              <Sparkles size={16} /> {map.isDetailed ? "New detailed map" : "Make a detailed mind map"}
            </button>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() =>
                print(
                  <>
                    <div className="mindmap-print">
                      <h2>{course.course}</h2>
                      <MindMap map={map.data} staticMode />
                    </div>
                    <MindMapOutline map={map.data} />
                  </>
                )
              }
            >
              <Download size={16} /> Download PDF
            </button>
          </div>
        )}
      </div>

      {view === "map" && (
        <>
          {mapStatus === "loading" && (
            <div className="banner" role="status">
              <span className="loading" style={{ margin: 0 }}><span className="spinner" /> Drawing a detailed mind map… this takes about a minute.</span>
            </div>
          )}
          {mapError && <p className="alert alert-error" role="alert">{mapError}</p>}
          {mapNote && <p className="banner" role="status">{mapNote}</p>}
          {!map.isDetailed && mapStatus !== "loading" && (
            <p className="muted" style={{ marginBottom: 12, fontSize: "0.92rem" }}>
              This quick map is built from the topic list. <QuotaNote kind="lesson" /> · A detailed map adds 4 levels of ideas, explanations and connections.
            </p>
          )}
          <MindMap
            key={map.key}
            map={map.data}
            topics={course.topics}
            onOpenTopic={(i) => router.push(`/topic?s=${encodeURIComponent(course.id)}&t=${i}`)}
          />
        </>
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
