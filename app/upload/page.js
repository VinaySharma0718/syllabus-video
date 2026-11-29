"use client";
// app/upload/page.js — "Let's start with your syllabus." Pick or drop a PDF, watch it upload,
// then follow the processing steps while our /api/topics route reads it.
// (The server re-checks everything — size, type, real PDF — the checks here are just for speed.)

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowRight, Check, FileText, Globe, Library, Lock, X } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { authHeaders, createCourse, refreshQuota, useMyLibrary } from "@/lib/library";
import QuotaNote from "@/components/QuotaNote";
import { PdfDoodle, WritingDoodle } from "@/components/landing/Doodles";

const MAX_BYTES = 4 * 1024 * 1024; // keep in sync with the server limit in api/topics/route.js
const STEPS = ["Uploading your file", "Reading your syllabus", "Finding the topics", "Building your course"];

function formatSize(bytes) {
  return bytes < 1024 * 1024 ? `${Math.round(bytes / 1024)} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

// fetch() can't report UPLOAD progress, but the older XMLHttpRequest can — so we use it here.
function uploadWithProgress(file, onProgress, xhrRef, headers = {}) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhrRef.current = xhr;
    xhr.open("POST", "/api/topics");
    // Tells the server who you are, so it uses YOUR daily allowance.
    for (const [name, value] of Object.entries(headers)) xhr.setRequestHeader(name, value);
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total);
    xhr.upload.onload = () => onProgress(1);
    xhr.onload = () => {
      let data = {};
      try { data = JSON.parse(xhr.responseText); } catch { /* not JSON */ }
      resolve({ ok: xhr.status >= 200 && xhr.status < 300, data });
    };
    xhr.onerror = () => reject(new Error("network"));
    xhr.onabort = () => reject(new Error("aborted"));
    const body = new FormData(); // the same envelope a normal HTML upload form uses
    body.append("file", file);
    xhr.send(body);
  });
}

export default function UploadPage() {
  const router = useRouter();
  const auth = useAuth();
  const library = useMyLibrary();
  const signedIn = Boolean(auth.user);
  const [visibility, setVisibility] = useState("private");
  const inputRef = useRef(null);
  const xhrRef = useRef(null);
  const [file, setFile] = useState(null);
  const [dragging, setDragging] = useState(false);
  const [phase, setPhase] = useState("pick"); // pick | working
  const [progress, setProgress] = useState(0); // upload progress 0..1
  const [step, setStep] = useState(0); // index into STEPS
  const [error, setError] = useState("");

  // While the server works we can't see inside it, so we advance the visible steps on a
  // gentle timer (they're honest about order, just not exact timing).
  useEffect(() => {
    if (phase !== "working" || step < 1) return;
    const timers = [
      setTimeout(() => setStep((s) => Math.max(s, 2)), 2500),
      setTimeout(() => setStep((s) => Math.max(s, 3)), 9000),
    ];
    return () => timers.forEach(clearTimeout);
  }, [phase, step]);

  function choose(chosen) {
    setError("");
    if (!chosen) return;
    if (chosen.type !== "application/pdf" && !chosen.name.toLowerCase().endsWith(".pdf")) {
      setError("That isn't a PDF. Please choose a .pdf file.");
      return;
    }
    if (chosen.size > MAX_BYTES) {
      setError(`That file is ${formatSize(chosen.size)}. The limit is 4 MB — try a smaller PDF.`);
      return;
    }
    // Some computers don't know the PDF type and report it as "" (empty). Label it as a PDF so
    // the server accepts it; the server still checks the real bytes ("%PDF") itself.
    setFile(chosen.type === "application/pdf" ? chosen : new File([chosen], chosen.name, { type: "application/pdf" }));
  }

  async function start() {
    if (!file) return;
    setPhase("working");
    setStep(0);
    setProgress(0);
    setError("");
    try {
      const { ok, data } = await uploadWithProgress(
        file,
        (p) => {
          setProgress(p);
          if (p >= 1) setStep((s) => Math.max(s, 1));
        },
        xhrRef,
        await authHeaders()
      );
      if (!ok || !Array.isArray(data.topics)) {
        setError(data.error || "Something went wrong. Please try again.");
        setPhase("pick");
        return;
      }
      setStep(STEPS.length); // all done
      refreshQuota();
      // Save it (to your account when logged in, otherwise to this browser), then open it.
      let id;
      try {
        id = await createCourse({ course: data.course, topics: data.topics, fileName: file.name, visibility }, auth);
      } catch (saveError) {
        console.error("Saving the course failed:", saveError?.message || saveError);
        setError("We found your topics, but couldn't save the course to your account. Please try again.");
        setPhase("pick");
        return;
      }
      router.push(`/topics?s=${encodeURIComponent(id)}`);
    } catch (e) {
      if (e.message !== "aborted") setError("Couldn't reach the server. Check your connection and try again.");
      setPhase("pick");
    }
  }

  function cancel() {
    xhrRef.current?.abort();
    setPhase("pick");
  }

  const recent = library.courses.slice(0, 3);

  return (
    <div className="container container-narrow app-main">
      <div className="page-head">
        <span className="eyebrow">Step 1 of 3</span>
        <h1 style={{ marginTop: 12 }}>Let&apos;s start with your syllabus.</h1>
        <p>Upload your course syllabus and we&apos;ll turn it into a visual learning experience.</p>
      </div>

      {phase === "working" ? (
        <div className="processing" role="status" aria-live="polite">
          <WritingDoodle className="processing-art" />
          <h2>{step === 0 ? "Uploading…" : "Reading your syllabus…"}</h2>
          <p className="muted" style={{ marginTop: 6 }}>{file?.name}</p>
          {step === 0 && (
            <div className="progress-track" style={{ maxWidth: 360, margin: "16px auto 0" }}>
              <div className="progress-fill" style={{ width: `${Math.round(progress * 100)}%` }} />
            </div>
          )}
          <ol className="processing-steps">
            {STEPS.map((label, i) => (
              <li key={label} className={i < step ? "done" : i === step ? "active" : ""}>
                <span className="step-dot">{i < step && <Check size={13} strokeWidth={3} />}</span>
                {label}
              </li>
            ))}
          </ol>
          <p className="muted" style={{ marginTop: 22, fontSize: "0.9rem" }}>This usually takes 5–20 seconds.</p>
          <button type="button" className="btn btn-ghost btn-sm" style={{ marginTop: 10 }} onClick={cancel}>
            Cancel
          </button>
        </div>
      ) : (
        <>
          {/* The whole area is a <label>, so clicking anywhere opens the file picker. */}
          <label
            className={`dropzone ${dragging ? "dragging" : ""}`}
            onDragOver={(e) => {
              e.preventDefault(); // allow dropping
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              choose(e.dataTransfer.files?.[0]);
            }}
          >
            <PdfDoodle className="pdf-icon" />
            <h2>{dragging ? "Drop it here" : "Drag & drop your syllabus"}</h2>
            <p className="hint">or click to browse your files</p>
            <span className="btn btn-sm" aria-hidden="true">Browse files</span>
            <div className="dropzone-meta">
              <span><FileText size={15} /> PDF only</span>
              <span>Max 4 MB</span>
              <span><Lock size={14} /> Never stored</span>
            </div>
            <div className="dropzone-meta" style={{ marginTop: 8 }}><QuotaNote kind="upload" /></div>
            <input
              ref={inputRef}
              type="file"
              accept="application/pdf,.pdf"
              onChange={(e) => {
                choose(e.target.files?.[0]);
                e.target.value = ""; // allow choosing the same file again
              }}
            />
          </label>

          {error && <p className="alert alert-error" role="alert">{error}</p>}

          {file && (
            <>
              <div className="file-row">
                <span className="file-badge"><FileText size={22} /></span>
                <div className="file-info">
                  <div className="file-name">{file.name}</div>
                  <div className="file-size">{formatSize(file.size)} · ready to upload</div>
                </div>
                <button type="button" className="icon-btn" aria-label="Remove file" onClick={() => setFile(null)}>
                  <X size={18} />
                </button>
              </div>
              {signedIn ? (
                <div className="visibility-choice" role="group" aria-label="Who can see this course?">
                  <button type="button" className="visibility-option" aria-pressed={visibility === "private"} onClick={() => setVisibility("private")}>
                    <Lock size={20} />
                    <span><strong>Just me</strong><span>Private to your account.</span></span>
                  </button>
                  <button type="button" className="visibility-option" aria-pressed={visibility === "public"} onClick={() => setVisibility("public")}>
                    <Globe size={20} />
                    <span><strong>Everyone</strong><span>Listed on Explore so other students can learn from it.</span></span>
                  </button>
                </div>
              ) : (
                auth.status === "ready" && (
                  <p className="muted" style={{ marginTop: 14, fontSize: "0.92rem" }}>
                    You&apos;re using LUMa as a guest: this course is saved on this device, and moves into your account automatically if you sign up.{" "}
                    <Link href="/login" className="text-link">Log in</Link> to save it to your account and share it.
                  </p>
                )
              )}
              <div className="upload-actions">
                <button type="button" className="btn btn-primary btn-lg" onClick={start}>
                  Find my topics <ArrowRight size={18} className="arrow" />
                </button>
              </div>
            </>
          )}
        </>
      )}

      {phase === "pick" && (
        <p className="resources-cta">
          Have lecture slides, notes or a textbook instead?{" "}
          <Link href="/resources" className="text-link">Build a course from your resources <ArrowRight size={15} /></Link>
        </p>
      )}

      {phase === "pick" && recent.length > 0 && (
        <section className="recent">
          <div className="recent-head">
            <h2>Continue where you left off</h2>
            <Link href="/history" className="text-link">My library <ArrowRight size={15} /></Link>
          </div>
          <ul className="library-list">
            {recent.map((s) => (
              <li key={s.id}>
                <Link href={`/topics?s=${encodeURIComponent(s.id)}`} className="library-item">
                  <span className="library-icon"><Library size={22} /></span>
                  <span className="library-text">
                    <strong>{s.course || s.fileName || "Untitled syllabus"}</strong>
                    <span>
                      {s.topics.length} topics · {s.lessonCount} lessons saved
                      {s.visibility === "public" ? " · Public" : ""}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
