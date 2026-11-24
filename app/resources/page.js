"use client";
// app/resources/page.js — "My resources": build a course from your own files (signed-in only).
// Files go straight from the browser into YOUR private folder in Supabase Storage (so there's no
// 4.5 MB limit), then our server reads them, deletes the uploads, and plans the course.
import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Check, FileText, Globe, Lock, Presentation, Type, X } from "lucide-react";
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

  if (auth.status !== "ready") {
    return <div className="container app-main"><div className="loading"><span className="spinner" /> Loading…</div></div>;
  }

  return (
    <div className="container container-narrow app-main">
      <div className="page-head">
        <span className="eyebrow">My resources</span>
        <h1 style={{ marginTop: 12 }}>Build a course from your own materials.</h1>
        <p>
          Add your lecture slides, notes, handouts or book chapters. LUMa organises them into topics,
          draws a mind map, and writes lessons, quizzes and notes from <em>your</em> material.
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
          <h2>{step === 0 ? `Uploading ${uploaded} of ${files.length}…` : "Building your course…"}</h2>
          <ol className="processing-steps">
            {STEPS.map((label, i) => (
              <li key={label} className={i < step ? "done" : i === step ? "active" : ""}>
                <span className="step-dot">{i < step && <Check size={13} strokeWidth={3} />}</span>
                {label}
              </li>
            ))}
          </ol>
          {notice && <p className="alert alert-warn" style={{ marginTop: 18 }}>{notice}</p>}
          <p className="muted" style={{ marginTop: 18, fontSize: "0.9rem" }}>This usually takes 20–60 seconds.</p>
        </div>
      ) : (
        <>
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
        </>
      )}
    </div>
  );
}
