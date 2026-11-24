"use client";
// app/topic/page.js — the page at "/topic": fetches the slides for the chosen topic
// and hands them to <SlidePlayer>.

import { useEffect, useState } from "react";
import Link from "next/link";
import SlidePlayer from "@/components/SlidePlayer";

export default function TopicPage() {
  const [topic, setTopic] = useState(null); // { title, course }
  // "status" is a tiny state machine: checking → loading → ready | error | missing
  const [status, setStatus] = useState("checking");
  const [slides, setSlides] = useState([]);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0); // bump to retry

  // Step 1: find out which topic was picked (saved by the topics page).
  useEffect(() => {
    let saved = null;
    try {
      const parsed = JSON.parse(sessionStorage.getItem("selectedTopic") || "null");
      if (parsed && typeof parsed.title === "string") saved = parsed;
    } catch {
      /* ignore broken storage */
    }
    /* eslint-disable react-hooks/set-state-in-effect -- reading browser-only storage once on mount */
    if (saved) setTopic(saved);
    else setStatus("missing");
    /* eslint-enable react-hooks/set-state-in-effect */
  }, []);

  // Step 2: get the slides — from this tab's cache if we made them before, else from our API.
  useEffect(() => {
    if (!topic) return;
    // "wb1" = whiteboard format. Changing it ignores lessons cached in the old format.
    const cacheKey = `wb1:${topic.course}:${topic.title}`;

    try {
      const cached = JSON.parse(sessionStorage.getItem(cacheKey) || "null");
      if (Array.isArray(cached) && cached.length > 0 && attempt === 0) {
        // Re-watching a topic costs no AI quota.
        /* eslint-disable-next-line react-hooks/set-state-in-effect -- using cached slides */
        setSlides(cached);
        setStatus("ready");
        return;
      }
    } catch {
      /* ignore */
    }

    // AbortController lets us cancel the request if the user leaves before it finishes.
    const controller = new AbortController();
    setStatus("loading");
    setError("");

    // async/await inside an effect: define an async function, then call it.
    (async () => {
      try {
        const response = await fetch("/api/slides", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ topic: topic.title, course: topic.course }),
          signal: controller.signal,
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok || !Array.isArray(data.slides)) {
          setError(data.error || "Couldn't create this lesson. Please try again.");
          setStatus("error");
          return;
        }
        try {
          sessionStorage.setItem(cacheKey, JSON.stringify(data.slides));
        } catch {
          /* storage full: fine, just don't cache */
        }
        setSlides(data.slides);
        setStatus("ready");
      } catch (err) {
        if (err.name === "AbortError") return; // we cancelled it on purpose
        setError("Couldn't reach the server. Check your connection and try again.");
        setStatus("error");
      }
    })();

    return () => controller.abort();
  }, [topic, attempt]);

  if (status === "missing") {
    return (
      <>
        <h1>No topic selected</h1>
        <p className="lead">Upload a syllabus and pick a topic to watch its lesson.</p>
        <Link href="/" className="btn btn-primary">Upload a syllabus</Link>
      </>
    );
  }

  return (
    <>
      <div className="row">
        <Link href="/topics" className="btn">← All topics</Link>
      </div>
      <h1>{topic?.title || "Loading…"}</h1>
      {topic?.course && <p className="lead">{topic.course}</p>}

      {(status === "checking" || status === "loading") && (
        <div className="loading" role="status">
          <span className="spinner" aria-hidden="true" />
          Creating your lesson. This usually takes 10–30 seconds.
        </div>
      )}

      {status === "error" && (
        <>
          <p className="alert alert-error" role="alert">{error}</p>
          <button type="button" className="btn btn-primary" onClick={() => setAttempt((a) => a + 1)}>
            Try again
          </button>
        </>
      )}

      {/* "key" makes React start a fresh player (back at slide 1) for each new lesson. */}
      {status === "ready" && <SlidePlayer key={topic.title} slides={slides} />}
    </>
  );
}
