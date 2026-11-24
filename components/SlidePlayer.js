"use client";
// components/SlidePlayer.js — the "video": shows one slide at a time and reads its
// narration aloud with the browser's built-in voice (the Web Speech API, speechSynthesis).
// It lives in components/ because it's a reusable building block, not a page of its own.

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";

const RATES = [0.75, 1, 1.25, 1.5];

// Asks "does this browser have speech?" in a way that is safe during server rendering.
// On the server the answer is null ("don't know yet"); in the browser it's true/false.
const noopSubscribe = () => () => {};
function useSpeechSupported() {
  return useSyncExternalStore(
    noopSubscribe,
    () => typeof window !== "undefined" && "speechSynthesis" in window,
    () => null
  );
}

// Chrome cuts off utterances longer than ~15 seconds, so we speak one sentence at a time.
function splitIntoSentences(text) {
  const parts = text.match(/[^.!?]+[.!?]+["')\]]*\s*|[^.!?]+$/g) || [text];
  return parts.map((s) => s.trim()).filter(Boolean);
}

// Small helpers for localStorage, which can throw in private windows: never let it crash us.
function loadSetting(key) {
  try { return localStorage.getItem(key) || ""; } catch { return ""; }
}
function saveSetting(key, value) {
  try { localStorage.setItem(key, value); } catch { /* ignore */ }
}

export default function SlidePlayer({ slides }) {
  const supported = useSpeechSupported();
  const [index, setIndex] = useState(0); // which slide is showing
  const [playing, setPlaying] = useState(false); // is narration running?
  const [finished, setFinished] = useState(false); // reached the end?
  const [voices, setVoices] = useState([]);
  const [voiceURI, setVoiceURI] = useState("");
  const [rate, setRate] = useState(1);
  const [speechError, setSpeechError] = useState("");

  // A "ref" is a value that survives redraws but doesn't cause one when changed.
  // Every time we start speaking we bump this number; callbacks from an OLD run see the
  // number has changed and do nothing. This stops a cancelled slide from skipping ahead.
  const runIdRef = useRef(0);

  const slide = slides[index];
  const isLast = index === slides.length - 1;

  // 1) Load the list of voices. Browsers fill it in asynchronously, so listen for changes.
  useEffect(() => {
    if (!supported) return;
    const synth = window.speechSynthesis;
    function loadVoices() {
      const list = synth.getVoices().slice();
      // English voices first, then alphabetical — easier to find a good one.
      list.sort((a, b) => {
        const ae = a.lang.startsWith("en") ? 0 : 1;
        const be = b.lang.startsWith("en") ? 0 : 1;
        return ae - be || a.name.localeCompare(b.name);
      });
      setVoices(list);
    }
    loadVoices();
    synth.addEventListener("voiceschanged", loadVoices);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- restoring saved settings from the browser on mount
    setVoiceURI(loadSetting("voiceURI"));
    setRate(Number(loadSetting("rate")) || 1);
    return () => synth.removeEventListener("voiceschanged", loadVoices);
  }, [supported]);

  // 2) The narrator. Runs whenever the slide, play state, voice or speed changes.
  useEffect(() => {
    if (!playing || !supported) return;
    const synth = window.speechSynthesis;
    const runId = ++runIdRef.current;
    const voice = voices.find((v) => v.voiceURI === voiceURI) || null;
    const sentences = splitIntoSentences(slide.narration);
    let next = 0;

    function speakNextSentence() {
      if (runId !== runIdRef.current) return; // an older run: ignore
      if (next >= sentences.length) {
        // Narration for this slide is done: move on, or stop at the end.
        if (isLast) {
          setPlaying(false);
          setFinished(true);
        } else {
          setIndex((i) => i + 1); // this re-runs the effect, which speaks the next slide
        }
        return;
      }
      const utterance = new SpeechSynthesisUtterance(sentences[next++]);
      if (voice) {
        utterance.voice = voice;
        utterance.lang = voice.lang;
      }
      utterance.rate = rate;
      utterance.onend = speakNextSentence; // when this sentence ends, speak the next
      utterance.onerror = (event) => {
        if (runId !== runIdRef.current) return;
        // "interrupted"/"canceled" just mean we stopped it on purpose (pause, next, etc.).
        if (event.error === "interrupted" || event.error === "canceled") return;
        console.error("Speech error:", event.error);
        setPlaying(false);
        setSpeechError(
          event.error === "not-allowed"
            ? "Your browser blocked the voice. Click Play to start it."
            : "The voice stopped unexpectedly. Try another voice, or press Play again."
        );
      };
      synth.speak(utterance);
    }

    synth.cancel(); // stop anything still talking
    synth.resume(); // un-stick Chrome if it was left in a paused state
    speakNextSentence();

    // Cleanup: runs before the next run, and when the player is hidden or removed
    // (e.g. you navigate to another page). Without it, the voice would keep talking.
    return () => {
      // eslint-disable-next-line react-hooks/exhaustive-deps -- bumping the counter is the point: it invalidates this run
      runIdRef.current++;
      synth.cancel();
    };
  }, [playing, supported, index, voiceURI, rate, voices, slide, isLast]);

  // 3) Stop talking if the tab is closed or reloaded.
  useEffect(() => {
    if (!supported) return;
    const stop = () => window.speechSynthesis.cancel();
    window.addEventListener("pagehide", stop);
    return () => window.removeEventListener("pagehide", stop);
  }, [supported]);

  // useCallback keeps the same function between redraws (needed by the keyboard effect below).
  const goTo = useCallback(
    (newIndex) => {
      setIndex(Math.max(0, Math.min(slides.length - 1, newIndex)));
      setFinished(false);
    },
    [slides.length]
  );

  const togglePlay = useCallback(() => {
    setSpeechError("");
    if (finished) {
      // At the end, "Play" means start again from the first slide.
      setIndex(0);
      setFinished(false);
      setPlaying(true);
      return;
    }
    // Pause = stop speaking. Resume = re-read the current slide from its start.
    // (speechSynthesis.pause()/resume() are unreliable across browsers, so we avoid them.)
    setPlaying((p) => !p);
  }, [finished]);

  // 4) Keyboard shortcuts: ← → to move, Space to play/pause.
  useEffect(() => {
    function onKey(event) {
      const tag = event.target?.tagName;
      if (tag === "SELECT" || tag === "INPUT" || tag === "BUTTON") return; // don't hijack controls
      if (event.key === "ArrowRight") goTo(index + 1);
      else if (event.key === "ArrowLeft") goTo(index - 1);
      else if (event.key === " " && supported) {
        event.preventDefault(); // stop Space from scrolling the page
        togglePlay();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [index, goTo, togglePlay, supported]);

  return (
    <div>
      {supported === false && (
        <p className="alert alert-warn" role="status">
          Your browser doesn&apos;t support spoken narration. You can still read the slides
          and their narration text. For voice, try a recent Chrome, Edge, or Safari.
        </p>
      )}

      {/* aria-live tells screen readers to announce the new slide when it changes. */}
      <section className="slide" aria-live="polite">
        <div className="slide-count">
          Slide {index + 1} of {slides.length}
        </div>
        {/* All AI text is rendered as plain React text {like this}. React escapes it,
            so even if the AI returned "<script>", it shows as harmless characters. */}
        <h2>{slide.title}</h2>
        <ul>
          {slide.bullets.map((bullet, i) => (
            <li key={i}>{bullet}</li>
          ))}
        </ul>
      </section>

      <div className="progress" aria-hidden="true">
        {slides.map((_, i) => (
          <span key={i} className={i <= index ? "done" : ""} />
        ))}
      </div>

      <div className="controls">
        <button type="button" className="btn" onClick={() => goTo(index - 1)} disabled={index === 0}>
          ◀ Previous
        </button>
        {supported && (
          <button type="button" className="btn btn-primary" onClick={togglePlay}>
            {playing ? "❚❚ Pause" : finished ? "↻ Replay" : "▶ Play"}
          </button>
        )}
        <button type="button" className="btn" onClick={() => goTo(index + 1)} disabled={isLast}>
          Next ▶
        </button>
      </div>

      {speechError && (
        <p className="alert alert-error" role="alert">
          {speechError}
        </p>
      )}

      {supported && (
        <div className="settings">
          <label>
            Voice
            <select
              value={voiceURI}
              onChange={(e) => {
                setVoiceURI(e.target.value);
                saveSetting("voiceURI", e.target.value);
              }}
            >
              <option value="">Browser default</option>
              {voices.map((v) => (
                <option key={v.voiceURI} value={v.voiceURI}>
                  {v.name} ({v.lang})
                </option>
              ))}
            </select>
          </label>
          <label>
            Speed
            <select
              value={rate}
              onChange={(e) => {
                setRate(Number(e.target.value));
                saveSetting("rate", e.target.value);
              }}
            >
              {RATES.map((r) => (
                <option key={r} value={r}>
                  {r}×
                </option>
              ))}
            </select>
          </label>
        </div>
      )}

      {/* The narration as text: useful without speech, for deaf users, and for revision. */}
      <details className="narration" open={supported === false}>
        <summary>Show narration text</summary>
        <p>{slide.narration}</p>
      </details>
    </div>
  );
}
