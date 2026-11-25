"use client";
// app/resources/page.js — "My resources": build a course from your own files (signed-in only).
// Files go straight from the browser into YOUR private folder in Supabase Storage (so there's no
// 4.5 MB limit), then our server reads them, deletes the uploads, and plans the course.
import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Check, FileText, Film, Globe, Lock, PlayCircle, Presentation, Type, X } from "lucide-react";
import { canonicalYouTube, youTubeId } from "@/lib/youtube";
import { useAuth } from "@/lib/auth";
import { authHeaders, refreshQuota } from "@/lib/library";
import { getSupabase } from "@/lib/supabase";
import QuotaNote from "@/components/QuotaNote";
import { BooksDoodle, WritingDoodle } from "@/components/landing/Doodles";

const MAX_FILES = 5;
const MAX_BYTES = 20 * 1024 * 1024;
const TYPES = {
  pdf: { mime: "application/pdf", label: "PDF", Icon: FileText },
  docx: { mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", label: "Word", Icon: FileText },
  pptx: { mime: "application/vnd.openxmlformats-officedocument.presentationml.presentation", label: "PowerPoint", Icon: Presentation },
  txt: { mime: "text/plain", label: "Text", Icon: Type },
  md: { mime: "text/markdown", label: "Markdown", Icon: Type },
};
const STEPS = ["Uploading your files", "Reading your materials", "Planning topics and a mind map", "Saving your course"];
const VIDEO_STEPS = ["Uploading your video", "Watching the video", "Writing timestamped notes", "Planning topics and a mind map"];
const MAX_MEDIA_BYTES = 50 * 1024 * 1024;
const MEDIA = {
  mp4: "video/mp4", webm: "video/webm", mov: "video/quicktime",
  mp3: "audio/mpeg", m4a: "audio/mp4", wav: "audio/wav",
};
const MODES = [
  { id: "files", label: "Files", Icon: FileText },
  { id: "youtube", label: "YouTube link", Icon: PlayCircle },
  { id: "video", label: "Video file", Icon: Film },
];

const extOf = (name) => name.toLowerCase().split(".").pop();
const formatSize = (b) => (b < 1024 * 1024 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 1024 / 1024).toFixed(1)} MB`);
// Storage paths only allow simple characters; keep the extension.
function safeName(name) {
  const ext = extOf(name);
  const base = name.slice(0, -(ext.length + 1)).replace(/[^A-Za-z0-9 ._()-]/g, "_").slice(0, 100) || "file";
  return `${base}.${ext}`;
}

export default function ResourcesPage() {
  const auth = useAuth();
  const router = useRouter();
  const inputRef = useRef(null);
  const [files, setFiles] = useState([]);
  const [title, setTitle] = useState("");
  const [visibility, setVisibility] = useState("private");
  const [dragging, setDragging] = useState(false);
  const [phase, setPhase] = useState("pick"); // pick | working
  const [step, setStep] = useState(0);
  const [uploaded, setUploaded] = useState(0);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [mode, setMode] = useState("files"); // files | youtube | video
  const [ytUrl, setYtUrl] = useState("");
  const [media, setMedia] = useState(null);
  const ytCanonical = canonicalYouTube(ytUrl);
  const steps = mode === "files" ? STEPS : VIDEO_STEPS;

  function add(list) {
    setError("");
    const next = [...files];
    for (const f of Array.from(list || [])) {
      if (!TYPES[extOf(f.name)]) {
        setError(`"${f.name}" isn't supported. Use PDF, Word (.docx), PowerPoint (.pptx), .txt or .md files.`);
        continue;
      }
      if (f.size > MAX_BYTES) {
        setError(`"${f.name}" is ${formatSize(f.size)}. Each file can be up to 20 MB.`);
        continue;
      }
      if (next.some((x) => x.name === f.name && x.size === f.size)) continue;
      if (next.length >= MAX_FILES) {
        setError(`You can add up to ${MAX_FILES} files per course.`);
        break;
      }
      next.push(f);
    }
    setFiles(next);
  }

  async function build() {
    if (!files.length) return;
    setPhase("working");
    setStep(0);
    setUploaded(0);
    setError("");
    const sb = getSupabase();
    const batch = crypto.randomUUID();
    const paths = [];
    let serverTookOver = false; // after this, the server cleans up the uploads itself
    try {
      // 1) Upload each file into the user's own private folder.
      for (const f of files) {
        const path = `${auth.user.id}/${batch}/${safeName(f.name)}`;
        const { error: upErr } = await sb.storage
          .from("resources")
          .upload(path, f, { contentType: TYPES[extOf(f.name)].mime, upsert: false });
        if (upErr) throw new Error(`Uploading "${f.name}" failed. ${upErr.message?.includes("mime") ? "That file type isn't allowed." : "Please try again."}`);
        paths.push(path);
        setUploaded((n) => n + 1);
      }
      // 2–4) The server reads, plans and saves. Steps advance on a gentle timer while it works.
      setStep(1);
      serverTookOver = true;
      const t1 = setTimeout(() => setStep((s) => Math.max(s, 2)), 4000);
      const t2 = setTimeout(() => setStep((s) => Math.max(s, 3)), 20000);
      const response = await fetch("/api/resources", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(await authHeaders()) },
        body: JSON.stringify({ paths, title: title.trim(), visibility }),
      });
      clearTimeout(t1);
      clearTimeout(t2);
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.id) throw new Error(data.error || "Something went wrong. Please try again.");
      setStep(STEPS.length);
      refreshQuota();
      if (data.skipped?.length) {
        setNotice(`Skipped: ${data.skipped.map((s) => `${s.name} (${s.reason})`).join(", ")}. Opening your course…`);
        await new Promise((r) => setTimeout(r, 3500));
      }
      router.push(`/topics?s=${encodeURIComponent(data.id)}`);
    } catch (e) {
      // If we stopped before the server took over, remove what we uploaded.
      if (paths.length && !serverTookOver) await sb.storage.from("resources").remove(paths).catch(() => {});
      setError(e.message || "Something went wrong. Please try again.");
      setPhase("pick");
    }
  }

  // YouTube link or a video/audio file → /api/video.
  async function buildVideo() {
    setPhase("working");
    setError("");
    const sb = getSupabase();
    let path = null;
    try {
      let payload;
      if (mode === "youtube") {
        setStep(1);
        payload = { source: "youtube", url: ytCanonical };
      } else {
        setStep(0);
        path = `${auth.user.id}/${crypto.randomUUID()}/${safeName(media.name)}`;
        const { error: upErr } = await sb.storage
          .from("resources")
          .upload(path, media, { contentType: MEDIA[extOf(media.name)], upsert: false });
        if (upErr) throw new Error(upErr.message?.toLowerCase().includes("mime") ? "That video type isn't allowed yet (the site owner needs to run supabase/video.sql)." : "Uploading your video failed. Please try again.");
        setStep(1);
        payload = { source: "file", path };
      }
      // The server cleans up the upload from here on.
      path = null;
      const t1 = setTimeout(() => setStep((s) => Math.max(s, 2)), 12000);
      const t2 = setTimeout(() => setStep((s) => Math.max(s, 3)), 35000);
      const response = await fetch("/api/video", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(await authHeaders()) },
        body: JSON.stringify({ ...payload, title: title.trim(), visibility }),
      });
      clearTimeout(t1);
      clearTimeout(t2);
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.id) throw new Error(data.error || "Something went wrong. Please try again.");
      setStep(VIDEO_STEPS.length);
      refreshQuota();
      router.push(`/topics?s=${encodeURIComponent(data.id)}`);
    } catch (e) {
      if (path) await sb.storage.from("resources").remove([path]).catch(() => {});
      setError(e.message || "Something went wrong. Please try again.");
      setPhase("pick");
    }
  }

  function chooseMedia(f) {
    setError("");
    if (!f) return;
    if (!MEDIA[extOf(f.name)]) {
      setError("Please choose an MP4, WebM, MOV, MP3, M4A or WAV file.");
      return;
    }
    if (f.size > MAX_MEDIA_BYTES) {
      setError(`That file is ${formatSize(f.size)}. Videos can be up to 50 MB — try a shorter clip or a YouTube link.`);
      return;
    }
    setMedia(f);
  }

  // Shared bottom of the form: title, visibility, allowance, build button.
  const canBuild = mode === "files" ? files.length > 0 : mode === "youtube" ? Boolean(ytCanonical) : Boolean(media);
  const formFooter = canBuild && (
    <>
      <label className="field" style={{ marginTop: 22 }}>
        <span>Course title <span className="muted">(optional)</span></span>
        <input className="text-input" maxLength={150} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Organic Chemistry midterm" />
      </label>
      <div className="visibility-choice" role="group" aria-label="Who can see this course?">
        <button type="button" className="visibility-option" aria-pressed={visibility === "private"} onClick={() => setVisibility("private")}>
          <Lock size={20} />
          <span><strong>Just me</strong><span>Private to your account.</span></span>
        </button>
        <button type="button" className="visibility-option" aria-pressed={visibility === "public"} onClick={() => setVisibility("public")}>
          <Globe size={20} />
          <span><strong>Everyone</strong><span>Topics and lessons are shared on Explore. Your files and notes stay private.</span></span>
        </button>
      </div>
      <div className="upload-actions" style={{ alignItems: "center", justifyContent: "space-between" }}>
        <QuotaNote kind="upload" />
        <button type="button" className="btn btn-primary btn-lg" onClick={mode === "files" ? build : buildVideo}>
          Build my course <ArrowRight size={18} className="arrow" />
        </button>
      </div>
    </>
  );

  if (auth.status !== "ready") {
    return <div className="container app-main"><div className="loading"><span className="spinner" /> Loading…</div></div>;
  }

  return (
    <div className="container container-narrow app-main">
      <div className="page-head">
        <span className="eyebrow">My resources</span>
        <h1 style={{ marginTop: 12 }}>Build a course from your own materials.</h1>
        <p>
          Add lecture slides, notes, handouts, book chapters, a YouTube lecture or your own recording.
          LUMa organises it into topics, draws a mind map, and writes lessons, quizzes and notes from <em>your</em> material.
        </p>
      </div>

      {!auth.user ? (
        <div className="empty">
          <BooksDoodle style={{ width: 120 }} />
          <h2 style={{ fontSize: "1.4rem", marginTop: 12 }}>Sign in to use My resources.</h2>
          <p>Your files are stored privately in your account while we read them.</p>
          <div style={{ display: "flex", gap: 12, justifyContent: "center", flexWrap: "wrap" }}>
            <Link href="/login" className="btn">Log in</Link>
            <Link href="/signup" className="btn btn-primary">Create a free account</Link>
          </div>
        </div>
      ) : phase === "working" ? (
        <div className="processing" role="status" aria-live="polite">
          <WritingDoodle className="processing-art" />
          <h2>{mode === "files" ? (step === 0 ? `Uploading ${uploaded} of ${files.length}…` : "Building your course…") : step === 0 ? "Uploading your video…" : "Watching the video…"}</h2>
          <ol className="processing-steps">
            {steps.map((label, i) => (
              <li key={label} className={i < step ? "done" : i === step ? "active" : ""}>
                <span className="step-dot">{i < step && <Check size={13} strokeWidth={3} />}</span>
                {label}
              </li>
            ))}
          </ol>
          {notice && <p className="alert alert-warn" style={{ marginTop: 18 }}>{notice}</p>}
          <p className="muted" style={{ marginTop: 18, fontSize: "0.9rem" }}>
            {mode === "files" ? "This usually takes 20–60 seconds." : "Videos usually take 1–3 minutes, depending on their length."}
          </p>
        </div>
      ) : (
        <>
          <div className="speed-group source-tabs" role="group" aria-label="What are you adding?">
            {MODES.map(({ id, label, Icon }) => (
              <button key={id} type="button" aria-pressed={mode === id} onClick={() => { setMode(id); setError(""); }}>
                <Icon size={16} /> {label}
              </button>
            ))}
          </div>

          {mode === "youtube" && (
            <div className="card youtube-box">
              <label className="field">
                <span>YouTube video link</span>
                <input
                  className="text-input"
                  inputMode="url"
                  placeholder="https://www.youtube.com/watch?v=…  or  https://youtu.be/…"
                  value={ytUrl}
                  onChange={(e) => setYtUrl(e.target.value)}
                />
              </label>
              {ytUrl && !ytCanonical && <p className="alert alert-warn">That doesn&apos;t look like a YouTube video link.</p>}
              {ytCanonical && (
                <div className="yt-preview">
                  {/* eslint-disable-next-line @next/next/no-img-element -- a small external thumbnail; no image optimisation needed */}
                  <img src={`https://i.ytimg.com/vi/${youTubeId(ytCanonical)}/hqdefault.jpg`} alt="Video thumbnail" width={240} height={135} />
                  <p className="muted">
                    LUMa will watch this video and turn it into timestamped notes, topics, a mind map and
                    lessons. The video must be public. Shorter videos (under ~30 minutes) work best on the free tier.
                  </p>
                </div>
              )}
              {formFooter}
            </div>
          )}

          {mode === "video" && (
            <>
              <label
                className={`dropzone ${dragging ? "dragging" : ""}`}
                onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
                onDragLeave={() => setDragging(false)}
                onDrop={(e) => { e.preventDefault(); setDragging(false); chooseMedia(e.dataTransfer.files?.[0]); }}
              >
                <Film size={64} strokeWidth={1.4} className="pdf-icon" />
                <h2>{dragging ? "Drop it here" : "Drag & drop a lecture video or recording"}</h2>
                <p className="hint">or click to choose one file</p>
                <span className="btn btn-sm" aria-hidden="true">Browse files</span>
                <div className="dropzone-meta">
                  <span>MP4 · WebM · MOV · MP3 · M4A · WAV</span>
                  <span>Up to 50 MB</span>
                  <span><Lock size={14} /> Deleted after processing</span>
                </div>
                <input type="file" accept="video/mp4,video/webm,video/quicktime,audio/mpeg,audio/mp4,audio/wav,.mp4,.webm,.mov,.mp3,.m4a,.wav" onChange={(e) => { chooseMedia(e.target.files?.[0]); e.target.value = ""; }} />
              </label>
              {media && (
                <div className="file-row">
                  <span className="file-badge"><Film size={20} /></span>
                  <div className="file-info">
                    <div className="file-name">{media.name}</div>
                    <div className="file-size">{formatSize(media.size)}</div>
                  </div>
                  <button type="button" className="icon-btn" aria-label="Remove video" onClick={() => setMedia(null)}><X size={18} /></button>
                </div>
              )}
              {error && <p className="alert alert-error" role="alert">{error}</p>}
              {formFooter}
            </>
          )}

          {mode === "youtube" && error && <p className="alert alert-error" role="alert">{error}</p>}

          {mode === "files" && (<>
          <label
            className={`dropzone ${dragging ? "dragging" : ""}`}
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              add(e.dataTransfer.files);
            }}
          >
            <BooksDoodle className="pdf-icon" style={{ width: 120, height: 100 }} />
            <h2>{dragging ? "Drop them here" : "Drag & drop your files"}</h2>
            <p className="hint">or click to choose up to {MAX_FILES} files</p>
            <span className="btn btn-sm" aria-hidden="true">Browse files</span>
            <div className="dropzone-meta">
              <span>PDF · Word · PowerPoint · Text</span>
              <span>Up to 20 MB each</span>
              <span><Lock size={14} /> Private to you</span>
            </div>
            <input
              ref={inputRef}
              type="file"
              multiple
              accept=".pdf,.docx,.pptx,.txt,.md,application/pdf"
              onChange={(e) => {
                add(e.target.files);
                e.target.value = "";
              }}
            />
          </label>

          {error && <p className="alert alert-error" role="alert">{error}</p>}

          {files.length > 0 && (
            <>
              <ul className="library-list" style={{ marginTop: 18 }}>
                {files.map((f, i) => {
                  const t = TYPES[extOf(f.name)];
                  return (
                    <li key={`${f.name}-${i}`} className="file-row" style={{ marginTop: 0 }}>
                      <span className="file-badge"><t.Icon size={20} /></span>
                      <div className="file-info">
                        <div className="file-name">{f.name}</div>
                        <div className="file-size">{t.label} · {formatSize(f.size)}</div>
                      </div>
                      <button type="button" className="icon-btn" aria-label={`Remove ${f.name}`} onClick={() => setFiles(files.filter((_, k) => k !== i))}>
                        <X size={18} />
                      </button>
                    </li>
                  );
                })}
              </ul>

              <label className="field" style={{ marginTop: 22 }}>
                <span>Course title <span className="muted">(optional)</span></span>
                <input className="text-input" maxLength={150} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Organic Chemistry midterm" />
              </label>

              <div className="visibility-choice" role="group" aria-label="Who can see this course?">
                <button type="button" className="visibility-option" aria-pressed={visibility === "private"} onClick={() => setVisibility("private")}>
                  <Lock size={20} />
                  <span><strong>Just me</strong><span>Private to your account.</span></span>
                </button>
                <button type="button" className="visibility-option" aria-pressed={visibility === "public"} onClick={() => setVisibility("public")}>
                  <Globe size={20} />
                  <span><strong>Everyone</strong><span>Topics and lessons are shared on Explore. Your files and notes stay private.</span></span>
                </button>
              </div>

              <div className="upload-actions" style={{ alignItems: "center", justifyContent: "space-between" }}>
                <QuotaNote kind="upload" />
                <button type="button" className="btn btn-primary btn-lg" onClick={build}>
                  Build my course <ArrowRight size={18} className="arrow" />
                </button>
              </div>
            </>
          )}
          </>)}
        </>
      )}
    </div>
  );
}
