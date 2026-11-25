// app/api/resources/route.js — "My resources": POST { paths, title, visibility } (signed-in only).
// The browser has already uploaded the files to the user's PRIVATE folder in Supabase Storage
// (that's how we avoid Vercel's 4.5 MB request limit). Here we:
//   1) check every path is inside the caller's own folder,
//   2) download + read each file as that user (PDF / Word / PowerPoint / text),
//   3) delete the uploads (we keep only the extracted text, privately),
//   4) ask Gemini ONCE for a course title, topics and a mind map,
//   5) save the course (+ the text, so lessons can be written from YOUR material).
import { rateLimit } from "@/lib/rateLimit";
import { checkQuota, supabaseForRequest } from "@/lib/quota";
import { isSameOrigin, readJsonLimited } from "@/lib/requestGuard";
import { ExtractError, extractFileText } from "@/lib/extract";
import { validateTopicInput } from "@/lib/validate";
import { PlanError, planCourse, saveCourse } from "@/lib/coursePlanner";

const MAX_FILES = 5;
const MAX_FILE_BYTES = 20 * 1024 * 1024;
// <user id>/<batch id>/<file name>: ids are UUIDs; names are plain (no slashes, no "..").
const PATH_RE = /^[0-9a-f-]{36}\/[0-9a-f-]{36}\/[A-Za-z0-9 ._()\-]{1,120}$/;

function fail(status, message, extraHeaders) {
  return Response.json({ error: message }, { status, headers: extraHeaders });
}


export async function POST(request) {
  if (!isSameOrigin(request)) return fail(403, "Not allowed.");
  const limited = rateLimit(request, "resources", { limit: 5, windowMs: 10 * 60 * 1000 });
  if (!limited.ok) {
    return fail(429, "Too many courses at once. Please wait a few minutes.", { "Retry-After": String(limited.retryAfter) });
  }

  // Signed-in users only: we act AS them, so storage and database rules apply to every step.
  const sb = supabaseForRequest(request);
  if (!sb) return fail(401, "Please log in to build a course from your resources.");
  const { data: userData, error: userError } = await sb.auth.getUser();
  const userId = userData?.user?.id;
  if (userError || !userId) return fail(401, "Your session has expired. Please log in again.");

  let paths = [];
  try {
    if (!(request.headers.get("content-type") || "").includes("application/json")) return fail(415, "Invalid request.");
    let body;
    try {
      body = await readJsonLimited(request, 4000);
    } catch (e) {
      return e.message === "too large" ? fail(413, "Request too large.") : fail(400, "Invalid request.");
    }

    // 1) Every path must be a well-formed path inside THIS user's folder.
    paths = Array.isArray(body?.paths) ? body.paths.filter((p) => typeof p === "string") : [];
    if (paths.length < 1 || paths.length > MAX_FILES) return fail(400, `Please add 1 to ${MAX_FILES} files.`);
    if (!paths.every((p) => PATH_RE.test(p) && p.startsWith(`${userId}/`) && !p.includes(".."))) {
      return fail(400, "Invalid file list.");
    }
    const title = validateTopicInput(body?.title, 150) || "";
    const visibility = body?.visibility === "public" ? "public" : "private";

    // Uses one "syllabus upload" from the daily allowance (counted only if this succeeds).
    const quota = await checkQuota(request, "upload");
    if (!quota.ok) return fail(429, quota.message);

    // 2) Download and read each file.
    const files = [];
    const skipped = [];
    for (const path of paths) {
      const name = path.split("/").pop();
      const { data: blob, error } = await sb.storage.from("resources").download(path);
      if (error || !blob) {
        skipped.push({ name, reason: "couldn't be downloaded" });
        continue;
      }
      if (blob.size > MAX_FILE_BYTES) {
        skipped.push({ name, reason: "is larger than 20 MB" });
        continue;
      }
      try {
        const { kind, text } = await extractFileText(new Uint8Array(await blob.arrayBuffer()), name);
        if (text.length < 40) skipped.push({ name, reason: "has no readable text (scanned pages aren't supported yet)" });
        else files.push({ name, kind, text });
      } catch (e) {
        skipped.push({ name, reason: e instanceof ExtractError ? e.message : "couldn't be read" });
        if (!(e instanceof ExtractError)) console.error("Extracting", name, "failed:", e?.message || e);
      }
    }

    // 3) Done with the uploads: delete them (we keep only text). Not fatal if it fails.
    const { error: removeError } = await sb.storage.from("resources").remove(paths);
    if (removeError) console.error("Removing uploads failed:", removeError.message);
    paths = [];

    if (files.length === 0) {
      return fail(422, skipped.length ? `We couldn't read your files: ${skipped.map((s) => `${s.name} ${s.reason}`).join("; ")}.` : "No readable files.");
    }

    // 4–5) One AI request for title, topics and mind map; then save course + text privately.
    let id;
    try {
      const plan = await planCourse(files, title);
      id = await saveCourse(sb, userId, {
        plan,
        title,
        visibility,
        material: files,
        kind: "resources",
        fileName: files.map((f) => f.name).join(", "),
      });
    } catch (e) {
      if (e instanceof PlanError) return fail(e.status, e.message);
      throw e;
    }

    await quota.commit();
    return Response.json({ id, skipped });
  } catch (error) {
    console.error("Unexpected error in /api/resources:", error);
    return fail(500, "Something went wrong. Please try again.");
  } finally {
    // If we bailed out early, still clean up the uploads.
    if (paths.length) await sb.storage.from("resources").remove(paths).catch(() => {});
  }
}
