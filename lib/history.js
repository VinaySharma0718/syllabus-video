// lib/history.js — remembers your syllabi and lessons in THIS browser (localStorage).
// localStorage is like sessionStorage, but it survives closing the tab or browser.
// No database or account needed (still 100% free), but the history lives only on this device:
// another phone/computer won't see it, and clearing browser data erases it.
//
// React components read it with useHistory(). Every change goes through write(), which saves,
// then tells all subscribed components to redraw — so every page stays in sync.

import { useSyncExternalStore } from "react";
import { validateMindmap, validateTopics, validateSlides, validateStudy } from "./validate.js";

const KEY = "syllabus-video-history-v1";
const MAX_SYLLABI = 20; // oldest ones are dropped after this, to stay inside storage limits
const EMPTY = Object.freeze({ syllabi: [] });

let cache = null; // the parsed history, so we don't re-read storage on every redraw
const listeners = new Set();

// ---------- reading & cleaning ----------

// Storage can be edited by hand (DevTools) or be from an older version, so we re-check every
// field with the same validators the server uses. Anything malformed is quietly dropped.
function sanitize(raw) {
  if (!raw || !Array.isArray(raw.syllabi)) return EMPTY;
  const syllabi = [];
  for (const s of raw.syllabi) {
    if (!s || typeof s.id !== "string") continue;
    const checked = validateTopics({ course: s.course, topics: s.topics });
    if (!checked) continue;
    const lessons = {};
    for (const [title, lesson] of Object.entries(s.lessons || {})) {
      const ok = lesson && validateSlides({ slides: lesson.slides });
      if (!ok) continue;
      lessons[title] = {
        slides: ok.slides,
        savedAt: Number(lesson.savedAt) || 0,
        lastSlide: Math.max(0, Math.min(ok.slides.length - 1, Number(lesson.lastSlide) || 0)),
        study: lesson.study ? validateStudy(lesson.study) || undefined : undefined,
      };
    }
    syllabi.push({
      id: s.id,
      course: checked.course,
      fileName: typeof s.fileName === "string" ? s.fileName.slice(0, 200) : "",
      topics: checked.topics,
      createdAt: Number(s.createdAt) || 0,
      lessons,
      mindmap: s.mindmap ? validateMindmap(s.mindmap) || undefined : undefined,
    });
  }
  return { syllabi };
}

function read() {
  if (cache) return cache;
  try {
    cache = sanitize(JSON.parse(localStorage.getItem(KEY) || "null"));
  } catch {
    cache = EMPTY; // storage blocked (some private windows) or broken JSON
  }
  return cache;
}

// ---------- writing ----------

function write(next) {
  let toSave = next;
  // If storage is full, drop the oldest syllabus and try again.
  for (;;) {
    try {
      localStorage.setItem(KEY, JSON.stringify(toSave));
      break;
    } catch (error) {
      const isQuota = error && (error.name === "QuotaExceededError" || error.code === 22);
      if (isQuota && toSave.syllabi.length > 1) {
        toSave = { syllabi: toSave.syllabi.slice(0, -1) };
        continue;
      }
      break; // storage unavailable: keep it in memory for this visit only
    }
  }
  cache = toSave;
  listeners.forEach((notify) => notify());
}

function updateSyllabus(id, change) {
  const current = read();
  write({ syllabi: current.syllabi.map((s) => (s.id === id ? change(s) : s)) });
}

function newId() {
  // randomUUID exists on https and localhost; the fallback covers anything else.
  return typeof crypto !== "undefined" && crypto.randomUUID
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

/** Save a newly uploaded syllabus. Returns its id. */
export function addSyllabus({ course, fileName, topics }) {
  const id = newId();
  const entry = { id, course: course || "", fileName: fileName || "", topics, createdAt: Date.now(), lessons: {} };
  write({ syllabi: [entry, ...read().syllabi].slice(0, MAX_SYLLABI) });
  return id;
}

export function deleteSyllabus(id) {
  write({ syllabi: read().syllabi.filter((s) => s.id !== id) });
}

export function clearHistory() {
  write(EMPTY);
}

/** Save (or replace) the generated lesson for one topic. */
export function saveLesson(syllabusId, topicTitle, slides) {
  updateSyllabus(syllabusId, (s) => ({
    ...s,
    lessons: { ...s.lessons, [topicTitle]: { slides, savedAt: Date.now(), lastSlide: 0 } },
  }));
}

/** Save the study tools (quiz, flashcards, summary, notes) for a saved lesson. */
export function saveStudy(syllabusId, topicTitle, study) {
  const s = read().syllabi.find((x) => x.id === syllabusId);
  const lesson = s?.lessons[topicTitle];
  if (!lesson) return false;
  updateSyllabus(syllabusId, (syl) => ({
    ...syl,
    lessons: { ...syl.lessons, [topicTitle]: { ...lesson, study } },
  }));
  return true;
}

/** Save a detailed mind map for a course. */
export function saveMindmap(syllabusId, mindmap) {
  updateSyllabus(syllabusId, (syl) => ({ ...syl, mindmap }));
}

/** Remember which slide you were on, so you can continue later. */
export function saveProgress(syllabusId, topicTitle, slideIndex) {
  const s = read().syllabi.find((x) => x.id === syllabusId);
  const lesson = s?.lessons[topicTitle];
  if (!lesson || lesson.lastSlide === slideIndex) return; // nothing changed: skip the write
  updateSyllabus(syllabusId, (syl) => ({
    ...syl,
    // Same slides array (not a copy), so the player doesn't think the lesson changed.
    lessons: { ...syl.lessons, [topicTitle]: { ...lesson, lastSlide: slideIndex } },
  }));
}

// ---------- reading from React ----------

function subscribe(onChange) {
  listeners.add(onChange);
  // If the history changes in ANOTHER tab, the browser fires a "storage" event here.
  const onStorage = (event) => {
    if (event.key === KEY) {
      cache = null;
      onChange();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(onChange);
    window.removeEventListener("storage", onStorage);
  };
}

/**
 * React hook: returns { syllabi: [...] }, or null while the page is first being prepared on
 * the server (the server can't see your browser's storage).
 */
export function useHistory() {
  return useSyncExternalStore(subscribe, read, () => null);
}

/** The current saved history, read once (for one-off tasks like importing into an account). */
export function readHistorySnapshot() {
  return typeof window === "undefined" ? EMPTY : read();
}
