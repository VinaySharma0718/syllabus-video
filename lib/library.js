// lib/library.js — the ONE place pages load and save courses, lessons and progress.
//
//   • Guests (not logged in): everything lives in this browser (lib/history.js), as before.
//   • Signed-in users: everything lives in their account (Supabase), so it follows them to
//     any device. The database's security rules decide who can see what.
//   • Public courses can be opened by anyone, logged in or not.
//
// Every course looks the same to the pages, wherever it came from:
//   { id, source: "local" | "cloud", course, fileName, topics, createdAt, visibility,
//     ownerId, ownerName, isOwner, lessonCount, lessons: { [topicTitle]: { slides, savedAt, lastSlide } } }
//
// Data from the database is re-checked with the same validators the server uses, so a
// tampered row can't break a page (and React only ever renders it as plain text anyway).

import { useEffect, useSyncExternalStore } from "react";
import { getSupabase } from "./supabase";
import { isAdmin, useAuth } from "./auth";
import * as local from "./history";
import { validateMindmap, validateSlides, validateStudy, validateTopics } from "./validate";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const COURSE_COLUMNS =
  "id, course, file_name, topics, visibility, owner_id, created_at, owner:profiles!courses_owner_id_fkey(display_name), lessons(count)";
const LOADING = Object.freeze({ status: "loading" });
const MISSING = Object.freeze({ status: "missing" });

// ---------- a tiny cache for database results (so pages share data and redraw together) ----------
const cache = new Map();
const listeners = new Set();
const emit = () => listeners.forEach((l) => l());
const subscribe = (l) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
function setEntry(key, value) {
  cache.set(key, value);
  emit();
}
function invalidate(prefix) {
  for (const k of [...cache.keys()]) if (k.startsWith(prefix)) cache.delete(k);
  emit();
}
/** Forget everything loaded from the database (used on log in / log out). */
export function clearCloudCache() {
  cache.clear();
  emit();
}
function useEntry(key) {
  return useSyncExternalStore(subscribe, () => (key ? cache.get(key) : undefined), () => undefined);
}

const courseKey = (id, userId) => `course:${id}:${userId || "guest"}`;
const mineKey = (userId) => `mine:${userId}`;
const PUBLIC_KEY = "public";
const ALL_KEY = "admin:courses";

// ---------- turning stored data into the shape pages use ----------

const localShapes = new WeakMap(); // keep the same object for the same saved course (stable renders)
function fromLocal(s) {
  if (!localShapes.has(s)) {
    localShapes.set(s, {
      ...s,
      source: "local",
      visibility: "private",
      ownerId: null,
      ownerName: "",
      isOwner: true,
      lessonCount: Object.keys(s.lessons).length,
    });
  }
  return localShapes.get(s);
}

function fromCloud(row, userId, lessonRows = null, progressRows = [], studyRows = []) {
  const checked = validateTopics({ course: row.course, topics: row.topics });
  if (!checked) return null;
  const lastSlides = new Map(progressRows.map((p) => [p.topic_title, p.last_slide]));
  const studies = new Map(studyRows.map((r) => [r.topic_title, r.data]));
  const lessons = {};
  for (const l of lessonRows || []) {
    const ok = validateSlides({ slides: l.slides });
    if (!ok) continue;
    lessons[l.topic_title] = {
      slides: ok.slides,
      savedAt: Date.parse(l.updated_at) || 0,
      lastSlide: Math.max(0, Math.min(ok.slides.length - 1, Number(lastSlides.get(l.topic_title)) || 0)),
      study: studies.has(l.topic_title) ? validateStudy(studies.get(l.topic_title)) || undefined : undefined,
    };
  }
  return {
    id: row.id,
    source: "cloud",
    course: checked.course,
    fileName: typeof row.file_name === "string" ? row.file_name : "",
    topics: checked.topics,
    createdAt: Date.parse(row.created_at) || 0,
    visibility: row.visibility === "public" ? "public" : "private",
    ownerId: row.owner_id,
    ownerName: row.owner?.display_name || "",
    isOwner: Boolean(userId) && row.owner_id === userId,
    lessonCount: lessonRows ? Object.keys(lessons).length : Number(row.lessons?.[0]?.count) || 0,
    lessons,
  };
}

// ---------- loading from the database ----------

async function loadCourse(id, userId) {
  const key = courseKey(id, userId);
  setEntry(key, LOADING);
  try {
    const sb = getSupabase();
    const { data: row, error } = await sb.from("courses").select(COURSE_COLUMNS).eq("id", id).maybeSingle();
    if (error) throw error;
    if (!row) return setEntry(key, MISSING); // doesn't exist, or it's private and not yours
    const { data: lessonRows, error: lessonError } = await sb
      .from("lessons")
      .select("topic_title, slides, updated_at")
      .eq("course_id", id);
    if (lessonError) throw lessonError;
    let progressRows = [];
    if (userId) {
      const { data } = await sb.from("progress").select("topic_title, last_slide").eq("course_id", id);
      progressRows = data || [];
    }
    // Study packs (quiz, flashcards, notes). If the table isn't installed yet, just skip them.
    const { data: studyRows } = await sb.from("study_packs").select("topic_title, data").eq("course_id", id);
    const course = fromCloud(row, userId, lessonRows, progressRows, studyRows || []);
    // Courses built from uploaded resources carry a kind and an AI mind map (resources.sql).
    // Loaded separately so databases without those columns keep working.
    if (course) {
      let { data: extra, error: extraError } = await sb.from("courses").select("kind, mindmap, source_url").eq("id", id).maybeSingle();
      if (extraError) ({ data: extra } = await sb.from("courses").select("kind, mindmap").eq("id", id).maybeSingle());
      course.kind = ["resources", "video"].includes(extra?.kind) ? extra.kind : "syllabus";
      course.mindmap = extra?.mindmap ? validateMindmap(extra.mindmap) : null;
      course.sourceUrl = typeof extra?.source_url === "string" ? extra.source_url : null;
    }
    setEntry(key, course ? { status: "ready", course } : MISSING);
  } catch (error) {
    console.error("Loading course failed:", error?.message || error);
    setEntry(key, { status: "error" });
  }
}

async function loadList(key, buildQuery, userId) {
  setEntry(key, LOADING);
  try {
    const { data, error } = await buildQuery(getSupabase().from("courses").select(COURSE_COLUMNS));
    if (error) throw error;
    setEntry(key, { status: "ready", courses: (data || []).map((r) => fromCloud(r, userId)).filter(Boolean) });
  } catch (error) {
    console.error("Loading courses failed:", error?.message || error);
    setEntry(key, { status: "error", courses: [] });
  }
}

// ---------- React hooks ----------

/** One course by id: from this browser first, otherwise from the database. */
export function useCourse(id) {
  const auth = useAuth();
  const hist = local.useHistory();
  const localCourse = hist?.syllabi.find((s) => s.id === id);
  const userId = auth.user?.id;
  const ready = auth.status === "ready" && hist !== null;
  const cloudKey = ready && !localCourse && id && UUID.test(id) && getSupabase() ? courseKey(id, userId) : null;
  const entry = useEntry(cloudKey);

  useEffect(() => {
    if (cloudKey && !entry) loadCourse(id, userId);
  }, [cloudKey, entry, id, userId]);

  if (!ready) return LOADING;
  if (localCourse) return { status: "ready", course: fromLocal(localCourse) };
  if (!cloudKey) return MISSING;
  return entry && entry.status !== "loading" ? entry : LOADING;
}

/** "My library": your account's courses when logged in, otherwise this browser's. */
export function useMyLibrary() {
  const auth = useAuth();
  const hist = local.useHistory();
  const userId = auth.user?.id;
  const key = auth.status === "ready" && userId && getSupabase() ? mineKey(userId) : null;
  const entry = useEntry(key);

  useEffect(() => {
    if (key && !entry) loadList(key, (q) => q.eq("owner_id", userId).order("created_at", { ascending: false }), userId);
  }, [key, entry, userId]);

  const localCourses = hist ? hist.syllabi.map(fromLocal) : [];
  if (auth.status !== "ready" || hist === null) return { status: "loading", mode: null, courses: [], localCourses };
  if (!userId) return { status: "ready", mode: "guest", courses: localCourses, localCourses };
  if (!entry || entry.status === "loading") return { status: "loading", mode: "account", courses: [], localCourses };
  return { status: entry.status, mode: "account", courses: entry.courses, localCourses };
}

/** Courses their owners shared with everyone (the Explore page). */
export function usePublicCourses() {
  const auth = useAuth();
  const key = auth.status === "ready" && getSupabase() ? `${PUBLIC_KEY}:${auth.user?.id || "guest"}` : null;
  const entry = useEntry(key);
  useEffect(() => {
    if (key && !entry)
      loadList(key, (q) => q.eq("visibility", "public").order("created_at", { ascending: false }).limit(60), auth.user?.id);
  }, [key, entry, auth.user?.id]);
  if (!getSupabase() && auth.status === "ready") return { status: "unavailable", courses: [] };
  return entry && entry.status !== "loading" ? entry : { status: "loading", courses: [] };
}

/** Admin page: every course (the database only allows this for admins). */
export function useAllCourses(enabled) {
  const auth = useAuth();
  const key = enabled ? ALL_KEY : null;
  const entry = useEntry(key);
  useEffect(() => {
    if (key && !entry) loadList(key, (q) => q.order("created_at", { ascending: false }).limit(300), auth.user?.id);
  }, [key, entry, auth.user?.id]);
  return entry && entry.status !== "loading" ? entry : { status: "loading", courses: [] };
}

// ---------- saving ----------

function patchCourse(id, userId, change) {
  const key = courseKey(id, userId);
  const entry = cache.get(key);
  if (entry?.status === "ready") setEntry(key, { status: "ready", course: change(entry.course) });
}
const refreshLists = () => {
  invalidate("mine:");
  invalidate(PUBLIC_KEY);
  invalidate(ALL_KEY);
};

/** Save a newly uploaded syllabus. Returns its id. */
export async function createCourse({ course, fileName, topics, visibility }, auth) {
  if (!auth?.user) return local.addSyllabus({ course, fileName, topics });
  const { data, error } = await getSupabase()
    .from("courses")
    .insert({
      course: course || "",
      file_name: String(fileName || "").slice(0, 200),
      topics,
      visibility: visibility === "public" ? "public" : "private",
    })
    .select("id")
    .single();
  if (error) throw error;
  refreshLists();
  return data.id;
}

/** Can this person replace an existing lesson ("New version")? */
export const canEditCourse = (course, auth) => course.source === "local" || course.isOwner || isAdmin(auth);

/**
 * Save a generated lesson. Returns false if it couldn't be stored (e.g. a guest watching a
 * public course): the lesson still plays, it just isn't saved.
 */
export async function saveLesson(course, topicTitle, slides, auth) {
  if (course.source === "local") {
    local.saveLesson(course.id, topicTitle, slides);
    return true;
  }
  const userId = auth?.user?.id;
  // Only the course owner (or an admin) may save lessons into a course — the database enforces
  // this too. Everyone else can still watch a lesson they generate; it just isn't saved.
  if (!userId || !canEditCourse(course, auth)) return false;
  const row = { course_id: course.id, topic_title: topicTitle, slides, created_by: userId };
  const { error } = await getSupabase().from("lessons").upsert(row, { onConflict: "course_id,topic_title" });
  if (error) throw error;
  patchCourse(course.id, userId, (c) => ({
    ...c,
    lessons: { ...c.lessons, [topicTitle]: { slides, savedAt: Date.now(), lastSlide: 0 } },
    lessonCount: Object.keys({ ...c.lessons, [topicTitle]: 1 }).length,
  }));
  refreshLists();
  return true;
}

/** Remember which slide you're on (your own progress, even on someone else's course). */
export async function saveProgress(course, topicTitle, slideIndex, auth) {
  if (!course) return; // nothing loaded yet: progress is a nice-to-have, never worth a crash
  if (course.source === "local") return local.saveProgress(course.id, topicTitle, slideIndex);
  const userId = auth?.user?.id;
  const lesson = course.lessons[topicTitle];
  if (!userId || !lesson || lesson.lastSlide === slideIndex) return;
  // Update the screen first (keeping the same slides, so the player doesn't restart)…
  patchCourse(course.id, userId, (c) => ({
    ...c,
    lessons: { ...c.lessons, [topicTitle]: { ...c.lessons[topicTitle], lastSlide: slideIndex } },
  }));
  // …then save it. Losing a progress write isn't serious, so we only log failures.
  const { error } = await getSupabase()
    .from("progress")
    .upsert(
      { user_id: userId, course_id: course.id, topic_title: topicTitle, last_slide: slideIndex },
      { onConflict: "user_id,course_id,topic_title" }
    );
  if (error) console.error("Saving progress failed:", error.message);
}

export async function setVisibility(course, visibility, auth) {
  const { error } = await getSupabase().from("courses").update({ visibility }).eq("id", course.id);
  if (error) throw error;
  patchCourse(course.id, auth?.user?.id, (c) => ({ ...c, visibility }));
  refreshLists();
}

export async function deleteCourse(course) {
  if (course.source === "local") return local.deleteSyllabus(course.id);
  const { error } = await getSupabase().from("courses").delete().eq("id", course.id);
  if (error) throw error;
  invalidate(`course:${course.id}`);
  refreshLists();
}

/** Copy every course saved in this browser into your account (private), then clear the browser copy. */
export async function importLocalCourses(auth) {
  const hist = local.readHistorySnapshot();
  let imported = 0;
  for (const s of hist.syllabi) {
    const id = await createCourse({ course: s.course, fileName: s.fileName, topics: s.topics, visibility: "private" }, auth);
    const lessons = Object.entries(s.lessons).map(([topic_title, l]) => ({
      course_id: id,
      topic_title,
      slides: l.slides,
      created_by: auth.user.id,
    }));
    if (lessons.length) {
      const { error } = await getSupabase().from("lessons").insert(lessons);
      if (error) throw error;
    }
    // Study packs (quiz, flashcards, notes) and the detailed mind map come along too, so
    // nothing a guest made is lost. These are extras: if one fails, the course still moves.
    const packs = Object.entries(s.lessons)
      .filter(([, l]) => l.study)
      .map(([topic_title, l]) => ({ course_id: id, topic_title, data: l.study, created_by: auth.user.id }));
    if (packs.length) {
      const { error } = await getSupabase().from("study_packs").insert(packs);
      if (error) console.error("Moving study tools failed:", error.message);
    }
    if (s.mindmap) {
      const { error } = await getSupabase().from("courses").update({ mindmap: s.mindmap }).eq("id", id);
      if (error) console.error("Moving the mind map failed:", error.message);
    }
    local.deleteSyllabus(s.id);
    imported++;
  }
  refreshLists();
  return imported;
}

// ---------- admin ----------

export async function adminListUsers() {
  const { data, error } = await getSupabase().rpc("admin_list_users");
  if (error) throw error;
  return data || [];
}

export async function adminSetRole(userId, role) {
  const { error } = await getSupabase().rpc("admin_set_role", { target: userId, new_role: role });
  if (error) throw error;
}

// ---------- talking to our own API as the logged-in user ----------

/** Headers that tell our server who you are (so it can use YOUR daily allowance). */
export async function authHeaders() {
  const sb = getSupabase();
  if (!sb) return {};
  const { data } = await sb.auth.getSession();
  const token = data.session?.access_token;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

// ---------- daily allowance ----------

/** Today's usage for the logged-in user: { status, quota: { unlimited, lessons_used, … } }. */
export function useQuota() {
  const auth = useAuth();
  const userId = auth.user?.id;
  const key = auth.status === "ready" && userId && getSupabase() ? `quota:${userId}` : null;
  const entry = useEntry(key);
  useEffect(() => {
    if (!key || entry) return;
    setEntry(key, LOADING);
    getSupabase()
      .rpc("my_quota")
      .then(({ data, error }) => setEntry(key, error || !data ? { status: "unavailable" } : { status: "ready", quota: data }));
  }, [key, entry]);
  if (auth.status !== "ready") return LOADING;
  if (!userId) return { status: "guest" };
  return entry && entry.status !== "loading" ? entry : LOADING;
}
/** Re-read the allowance (after an upload or a new lesson). */
export const refreshQuota = () => invalidate("quota:");

// ---------- reuse: lessons other courses already have ----------

/**
 * Looks for an existing lesson on the same topic (same name, ignoring capitals) in any course
 * you can see — your own or a public one. Reusing it costs no AI quota at all.
 * Returns { slides, fromCourse } or null.
 */
export async function findReusableLesson(topicTitle, excludeCourseId) {
  const sb = getSupabase();
  if (!sb || !topicTitle) return null;
  // "%" and "_" are wildcards in ILIKE; escape them so we only match the exact name.
  const exact = topicTitle.replace(/[\\%_]/g, (c) => `\\${c}`);
  let query = sb.from("lessons").select("slides, updated_at, courses!inner(course)").ilike("topic_title", exact);
  if (excludeCourseId && UUID.test(excludeCourseId)) query = query.neq("course_id", excludeCourseId);
  const { data, error } = await query.order("updated_at", { ascending: false }).limit(3);
  if (error) {
    console.error("Looking for a reusable lesson failed:", error.message);
    return null;
  }
  for (const row of data || []) {
    const ok = validateSlides({ slides: row.slides });
    if (ok) return { slides: ok.slides, fromCourse: row.courses?.course || "" };
  }
  return null;
}

// ---------- study tools ----------

/** Save a topic's study pack. Returns false if this person can't store it (it still shows). */
export async function saveStudyPack(course, topicTitle, study, auth) {
  if (course.source === "local") return local.saveStudy(course.id, topicTitle, study);
  const userId = auth?.user?.id;
  if (!userId || !canEditCourse(course, auth)) return false;
  const { error } = await getSupabase()
    .from("study_packs")
    .upsert({ course_id: course.id, topic_title: topicTitle, data: study, created_by: userId }, { onConflict: "course_id,topic_title" });
  if (error) throw error;
  patchCourse(course.id, userId, (c) =>
    c.lessons[topicTitle] ? { ...c, lessons: { ...c.lessons, [topicTitle]: { ...c.lessons[topicTitle], study } } } : c
  );
  return true;
}

// Each student's own quiz/flashcard progress for a topic: { quizBest, cards: [box…], streak, … }.
// Signed in → saved to the account (study_progress table). Guest → saved in this browser.
const LOCAL_PROGRESS_KEY = "luma-study-progress-v1";
const localProgressKey = (course, topicTitle) => `${course.id}::${topicTitle}`;
function readLocalProgress() {
  try {
    const parsed = JSON.parse(localStorage.getItem(LOCAL_PROGRESS_KEY) || "{}");
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

/** Cleans progress data (it may have been edited by hand in the browser). */
function cleanProgress(p) {
  const o = p && typeof p === "object" ? p : {};
  const int = (v, max) => Math.max(0, Math.min(max, Number.parseInt(v, 10) || 0));
  return {
    quizBest: int(o.quizBest, 100),
    quizAttempts: int(o.quizAttempts, 10000),
    cards: Array.isArray(o.cards) ? o.cards.slice(0, 30).map((b) => Math.max(1, Math.min(3, int(b, 3) || 1))) : [],
    bestStreak: int(o.bestStreak, 1000),
    sessions: int(o.sessions, 100000),
  };
}

export async function loadStudyProgress(course, topicTitle, auth) {
  const userId = auth?.user?.id;
  if (userId && course.source === "cloud") {
    const { data } = await getSupabase()
      .from("study_progress")
      .select("data")
      .eq("course_id", course.id)
      .eq("topic_title", topicTitle)
      .maybeSingle();
    return cleanProgress(data?.data);
  }
  return cleanProgress(readLocalProgress()[localProgressKey(course, topicTitle)]);
}

export async function saveStudyProgress(course, topicTitle, progress, auth) {
  const clean = cleanProgress(progress);
  const userId = auth?.user?.id;
  if (userId && course.source === "cloud") {
    const { error } = await getSupabase()
      .from("study_progress")
      .upsert({ user_id: userId, course_id: course.id, topic_title: topicTitle, data: clean }, { onConflict: "user_id,course_id,topic_title" });
    if (error) console.error("Saving study progress failed:", error.message);
    return;
  }
  try {
    const all = readLocalProgress();
    all[localProgressKey(course, topicTitle)] = clean;
    localStorage.setItem(LOCAL_PROGRESS_KEY, JSON.stringify(all));
  } catch {
    /* storage unavailable: progress lasts for this visit only */
  }
}

// ---------- detailed mind maps ----------

/** Save a detailed mind map on a course (owner/admin, or this browser for guest courses). */
export async function saveMindmap(course, mindmap, auth) {
  if (course.source === "local") {
    local.saveMindmap(course.id, mindmap);
    return true;
  }
  if (!auth?.user || !canEditCourse(course, auth)) return false;
  const { error } = await getSupabase().from("courses").update({ mindmap }).eq("id", course.id);
  if (error) throw error;
  patchCourse(course.id, auth.user.id, (c) => ({ ...c, mindmap }));
  return true;
}

/** Courses built from the student's own files or a video have private source material. */
export const hasOwnMaterial = (course) => course?.kind === "resources" || course?.kind === "video";
