"use client";
// components/study/StudyTools.js — the "Study tools" panel under a lesson:
// Quiz · Flashcards · Summary · Notes, plus PDF downloads. The materials are created from the
// lesson in ONE AI request (button below), then saved so they never cost quota again.
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Download, FileText, Layers, ListChecks, NotebookPen, Sparkles } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { authHeaders, loadStudyProgress, refreshQuota, saveStudyPack, saveStudyProgress } from "@/lib/library";
import QuotaNote from "@/components/QuotaNote";
import WhiteboardSlide from "@/components/Whiteboard";
import Quiz from "./Quiz";
import Flashcards from "./Flashcards";
import usePrint from "./usePrint";
import { CheatSheet, OpenNoteSheet, ShortNotesSheet, SummarySheet } from "./Sheets";

const TABS = [
  { id: "quiz", label: "Quiz", Icon: ListChecks },
  { id: "cards", label: "Flashcards", Icon: Layers },
  { id: "summary", label: "Summary", Icon: FileText },
  { id: "notes", label: "Notes", Icon: NotebookPen },
];
const NOTE_TYPES = [
  { id: "cheat", label: "A4 cheat sheet" },
  { id: "open", label: "Open-note exam" },
  { id: "short", label: "Short notes" },
];

export default function StudyTools({ course, topicTitle, lesson }) {
  const auth = useAuth();
  const [unsaved, setUnsaved] = useState(null); // made, but couldn't be stored
  const study = unsaved || lesson.study;
  const [tab, setTab] = useState("quiz");
  const [noteType, setNoteType] = useState("cheat");
  const [status, setStatus] = useState("idle");
  const [error, setError] = useState("");
  const [progress, setProgress] = useState(null);
  const { print, portal } = usePrint();

  // Latest values for async code.
  const latest = useRef({ course, auth });
  useEffect(() => {
    latest.current = { course, auth };
  });

  // Load this student's quiz/flashcard progress once the study tools exist.
  const hasStudy = Boolean(study);
  const userId = auth.user?.id;
  useEffect(() => {
    if (!hasStudy || auth.status !== "ready") return;
    let cancelled = false;
    loadStudyProgress(latest.current.course, topicTitle, latest.current.auth).then((p) => {
      if (!cancelled) setProgress(p);
    });
    return () => {
      cancelled = true;
    };
  }, [hasStudy, topicTitle, userId, auth.status]);

  function updateProgress(next) {
    setProgress(next);
    saveStudyProgress(latest.current.course, topicTitle, next, latest.current.auth);
  }

  async function create() {
    setStatus("loading");
    setError("");
    try {
      const response = await fetch("/api/study", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(await authHeaders()) },
        body: JSON.stringify({ course: course.course, topic: topicTitle, slides: lesson.slides }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.study) {
        setError(data.error || "Couldn't create study tools. Please try again.");
        setStatus("error");
        return;
      }
      let stored = false;
      try {
        stored = await saveStudyPack(latest.current.course, topicTitle, data.study, latest.current.auth);
      } catch (e) {
        console.error("Saving study tools failed:", e?.message || e);
      }
      if (!stored) setUnsaved(data.study);
      refreshQuota();
      setStatus("idle");
    } catch {
      setError("Couldn't reach the server. Check your connection and try again.");
      setStatus("error");
    }
  }

  const sheetProps = { course: course.course, topic: topicTitle };
  const noteSheet =
    study &&
    (noteType === "cheat" ? (
      <CheatSheet notes={study.notes} {...sheetProps} />
    ) : noteType === "open" ? (
      <OpenNoteSheet notes={study.notes} {...sheetProps} />
    ) : (
      <ShortNotesSheet notes={study.notes} {...sheetProps} />
    ));

  // The whole lesson as a PDF: every slide (finished board) with its narration underneath.
  const lessonPrint = (
    <div className="lesson-print">
      {lesson.slides.map((slide, i) => (
        <section key={i} className="lesson-print-page">
          <p className="lesson-print-meta">{course.course} · {topicTitle} · Slide {i + 1} of {lesson.slides.length}</p>
          <WhiteboardSlide slide={slide} slideIndex={i} revealTarget={0} instant />
          <p className="lesson-print-narration">{slide.narration}</p>
        </section>
      ))}
    </div>
  );

  return (
    <section className="study" aria-labelledby="study-heading">
      <div className="study-head">
        <div>
          <h2 id="study-heading">Study tools</h2>
          <p className="muted">Test yourself, drill the key ideas, and take notes into your exam.</p>
        </div>
        <button type="button" className="btn btn-sm" onClick={() => print(lessonPrint)}>
          <Download size={16} /> Lesson as PDF
        </button>
      </div>

      {!study ? (
        <div className="study-empty">
          <Sparkles size={28} />
          <h3>Turn this lesson into a quiz, flashcards and notes</h3>
          <p className="muted">One click makes all four: a quiz, a flashcard game, a summary sheet, and A4 / open-note / short notes.</p>
          {status === "error" && <p className="alert alert-error" role="alert">{error}</p>}
          <button type="button" className="btn btn-primary" onClick={create} disabled={status === "loading"}>
            {status === "loading" ? "Creating… (about 20–40 seconds)" : "Create study tools"}
          </button>
          <QuotaNote kind="lesson" />
        </div>
      ) : (
        <>
          {unsaved && (
            <p className="banner" role="status">
              {auth.user
                ? "These study tools aren't saved to this course (only its owner can save), but you can use them now."
                : "Log in to save these study tools and your progress."}
              {!auth.user && <Link href="/login" className="btn btn-sm">Log in</Link>}
            </p>
          )}

          <div className="study-tabs" role="tablist" aria-label="Study tools">
            {TABS.map(({ id, label, Icon }) => (
              <button key={id} type="button" role="tab" aria-selected={tab === id} className={tab === id ? "active" : ""} onClick={() => setTab(id)}>
                <Icon size={17} /> {label}
              </button>
            ))}
          </div>

          <div className="study-panel" role="tabpanel">
            {tab === "quiz" && (
              <Quiz
                key={topicTitle}
                questions={study.quiz}
                best={progress?.quizBest || 0}
                onFinish={(score) =>
                  updateProgress({ ...(progress || {}), quizBest: Math.max(progress?.quizBest || 0, score), quizAttempts: (progress?.quizAttempts || 0) + 1 })
                }
              />
            )}
            {tab === "cards" &&
              (progress ? (
                <Flashcards key={topicTitle} cards={study.flashcards} progress={progress} onProgress={updateProgress} signedIn={Boolean(auth.user)} />
              ) : (
                <div className="loading"><span className="spinner" /> Loading your progress…</div>
              ))}
            {tab === "summary" && (
              <>
                <div className="sheet-toolbar">
                  <button type="button" className="btn btn-sm" onClick={() => print(<SummarySheet summary={study.summary} {...sheetProps} />)}>
                    <Download size={16} /> Download PDF
                  </button>
                </div>
                <SummarySheet summary={study.summary} {...sheetProps} />
              </>
            )}
            {tab === "notes" && (
              <>
                <div className="sheet-toolbar">
                  <div className="speed-group" role="group" aria-label="Type of notes">
                    {NOTE_TYPES.map((n) => (
                      <button key={n.id} type="button" aria-pressed={noteType === n.id} onClick={() => setNoteType(n.id)}>
                        {n.label}
                      </button>
                    ))}
                  </div>
                  <button type="button" className="btn btn-sm" onClick={() => print(noteSheet)}>
                    <Download size={16} /> Download PDF
                  </button>
                </div>
                {noteSheet}
              </>
            )}
          </div>
        </>
      )}
      {portal}
    </section>
  );
}
