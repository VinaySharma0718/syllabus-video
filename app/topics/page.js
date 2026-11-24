"use client";
// app/topics/page.js — "Your course is ready!": the topics of one syllabus, at
// /topics?s=<syllabus id>. The id is in the URL, so Back, bookmarks and the library all work.

import { Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, ArrowRight, BookOpen, CircleCheck, FileText, Play } from "lucide-react";
import { useHistory } from "@/lib/history";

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
  const syllabusId = useSearchParams().get("s") || "";
  const history = useHistory();

  if (history === null) return <Loading />;

  const syllabus = history.syllabi.find((s) => s.id === syllabusId);
  if (!syllabus) {
    return (
      <div className="container container-narrow app-main">
        <div className="empty">
          <h1 style={{ fontSize: "1.8rem" }}>We couldn&apos;t find that course.</h1>
          <p>It may have been deleted, or it was saved in a different browser.</p>
          <div style={{ display: "flex", gap: 12, justifyContent: "center", flexWrap: "wrap" }}>
            <Link href="/history" className="btn">Open my library</Link>
            <Link href="/upload" className="btn btn-primary">Upload a syllabus</Link>
          </div>
        </div>
      </div>
    );
  }

  const savedCount = Object.keys(syllabus.lessons).length;

  return (
    <div className="container app-main">
      <button type="button" className="back-link" onClick={() => router.back()}>
        <ArrowLeft size={16} /> Back
      </button>

      <div className="page-head">
        <span className="ready-badge"><CircleCheck size={16} /> Your course is ready!</span>
        <h1 style={{ marginTop: 16 }}>{syllabus.course || "Your course"}</h1>
        <div className="course-meta">
          <span><BookOpen size={16} /> {syllabus.topics.length} topics</span>
          {savedCount > 0 && <span><Play size={15} /> {savedCount} {savedCount === 1 ? "lesson" : "lessons"} saved</span>}
          {syllabus.fileName && <span><FileText size={16} /> {syllabus.fileName}</span>}
        </div>
        <p>Pick a topic and LUMA will create a narrated whiteboard lesson for it.</p>
      </div>

      <ul className="topic-grid stagger">
        {syllabus.topics.map((topic, index) => {
          const lesson = syllabus.lessons[topic.title];
          const progressText =
            lesson && lesson.lastSlide > 0 ? `Slide ${lesson.lastSlide + 1}/${lesson.slides.length}` : "Saved";
          return (
            <li key={topic.title} style={{ "--i": Math.min(index, 12) }}>
              <Link href={`/topic?s=${encodeURIComponent(syllabus.id)}&t=${index}`} className="topic-card">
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
