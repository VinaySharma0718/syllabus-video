"use client";
// components/SlidePlayer.js — the "video": shows one whiteboard slide at a time and reads its
// narration aloud with the browser's built-in voice (the Web Speech API, speechSynthesis).
// It lives in components/ because it's a reusable building block, not a page of its own.
//
// Timing rules:
//  • The narration is spoken one sentence at a time. As each sentence starts, the whiteboard
//    draws the matching share of the slide (title → icons → bullets → caption).
//  • We move to the next slide only when BOTH the narration and the drawing have finished.
//  • Changing speed or voice does NOT restart anything: it applies from the next sentence.
//  • Pause then Play continues from the sentence you paused on (not the start of the slide).

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw, Settings2, Volume2 } from "lucide-react";
import WhiteboardSlide, { buildSteps } from "./Whiteboard";

const RATES = [0.5, 0.75, 1, 1.25, 1.5, 2];
const PITCHES = [
  { label: "Deeper", value: 0.85 },
  { label: "Normal", value: 1 },
  { label: "Brighter", value: 1.15 },
];
const PREVIEW_TEXT = "Hi! This is how I will sound when I narrate your lessons.";
const PAUSE_AFTER_SLIDE_MS = 700; // a short breath on the finished board before moving on
const MAX_WAIT_FOR_DRAWING_MS = 12000; // safety net only if the drawing gets stuck (e.g. hidden tab)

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

// Respect the operating system's "reduce motion" setting: then we skip the drawing animation.
function subscribeReducedMotion(callback) {
  const query = window.matchMedia("(prefers-reduced-motion: reduce)");
  query.addEventListener("change", callback);
  return () => query.removeEventListener("change", callback);
}
function useReducedMotion() {
  return useSyncExternalStore(
    subscribeReducedMotion,
    () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    () => false
  );
}

// Scores a voice: higher = more natural-sounding. Browsers name their best voices with words
// like "Natural" (Microsoft Edge), "Google", "Neural", "Enhanced" or "Premium" (Apple).
function voiceScore(voice) {
  const name = voice.name.toLowerCase();
  if (!voice.lang.toLowerCase().startsWith("en")) return -10; // our lessons are in English
  let score = 0;
  if (name.includes("natural")) score += 6;
  if (/online|neural|premium|enhanced/.test(name)) score += 3;
  if (name.includes("google")) score += 3;
  if (/en-us/i.test(voice.lang)) score += 1;
  if (!voice.localService) score += 1; // cloud voices usually sound better
  return score;
}

// A short, readable name: "Microsoft Aria Online (Natural) - English (United States)" → "Aria (Natural)".
function voiceLabel(voice) {
  const natural = /natural/i.test(voice.name);
  let name = voice.name
    .replace(/^(Microsoft|Google|Apple)\s+/i, "")
    .replace(/\s*\(Natural\)/i, "")
    .replace(/\s+Online/i, "")
    .replace(/\s+-\s+.*$/, "")
    .trim();
  if (!name) name = voice.name;
  return natural ? `${name} (Natural)` : name;
}

// Groups voices for the picker: the most natural ones first, then English by accent
// ("English (United Kingdom)"…), then every other language.
function groupVoices(voices) {
  const regionName = (code) => {
    try {
      return new Intl.DisplayNames(["en"], { type: "region" }).of(code) || code;
    } catch {
      return code;
    }
  };
  const languageName = (code) => {
    try {
      return new Intl.DisplayNames(["en"], { type: "language" }).of(code) || code;
    } catch {
      return code;
    }
  };
  const byScore = (a, b) => voiceScore(b) - voiceScore(a) || voiceLabel(a).localeCompare(voiceLabel(b));
  const natural = voices.filter((v) => voiceScore(v) >= 6).sort(byScore);
  const groups = new Map();
  for (const v of voices) {
    if (voiceScore(v) >= 6) continue;
    const [lang, region] = v.lang.replace("_", "-").split("-");
    const label =
      lang.toLowerCase() === "en"
        ? `English${region ? ` (${regionName(region.toUpperCase())})` : ""}`
        : `Other languages: ${languageName(lang)}`;
    if (!groups.has(label)) groups.set(label, []);
    groups.get(label).push(v);
  }
  const sorted = [...groups.entries()]
    .sort(([a], [b]) => (a.startsWith("Other") - b.startsWith("Other")) || a.localeCompare(b))
    .map(([label, list]) => ({ label, voices: list.sort(byScore) }));
  return natural.length ? [{ label: "Most natural", voices: natural }, ...sorted] : sorted;
}

// Chrome cuts off utterances longer than ~15 seconds, so we speak one sentence at a time.
function splitIntoSentences(text) {
  const parts = text.match(/[^.!?]+[.!?]+["')\]]*\s*|[^.!?]+$/g) || [text];
  const sentences = parts.map((s) => s.trim()).filter(Boolean);
  return sentences.length ? sentences : [text];
}

// Small helpers for localStorage, which can throw in private windows: never let it crash us.
function loadSetting(key) {
  try { return localStorage.getItem(key) || ""; } catch { return ""; }
}
function saveSetting(key, value) {
  try { localStorage.setItem(key, value); } catch { /* ignore */ }
}

/**
 * props.slides         the lesson: [{ title, bullets, narration, icons, highlight }]
 * props.initialIndex   which slide to open on (e.g. where you stopped last time)
 * props.onSlideChange  called with the slide number whenever it changes (saves progress)
 */
export default function SlidePlayer({ slides, initialIndex = 0, onSlideChange }) {
  const supported = useSpeechSupported();
  const reducedMotion = useReducedMotion();
  const [index, setIndex] = useState(() => Math.max(0, Math.min(slides.length - 1, initialIndex)));
  const [playing, setPlaying] = useState(false); // is narration running?
  const [finished, setFinished] = useState(false); // reached the end?
  const [voices, setVoices] = useState([]);
  const [voiceURI, setVoiceURI] = useState(""); // "" = Auto (best available)
  const [rate, setRate] = useState(1);
  const [pitch, setPitch] = useState(1);
  const [previewing, setPreviewing] = useState(false);
  const [speechError, setSpeechError] = useState("");
  // Which sentence of which slide is being spoken: drives how much of the board is drawn.
  const [spoken, setSpoken] = useState(null); // { slide, sentence, total }

  // "Refs" hold values that survive redraws WITHOUT causing one, and that callbacks can read
  // at any moment. They are the key to not restarting the narration when settings change.
  const runIdRef = useRef(0); // bumped on every (re)start; old callbacks see a mismatch and stop
  const sentenceRef = useRef({ slide: -1, sentence: 0 }); // where to (re)start speaking
  const rateRef = useRef(1);
  const pitchRef = useRef(1);
  const voiceRef = useRef(null);
  const playingRef = useRef(false);
  const indexRef = useRef(index);
  const narrationDoneRef = useRef(-1); // slide number whose narration has finished
  const boardDoneRef = useRef(-1); // slide number whose drawing has finished
  const advanceTimerRef = useRef(null);
  const reducedMotionRef = useRef(false);

  const slide = slides[index];
  const isLast = index === slides.length - 1;

  // The best-sounding voice this browser has. Used when the user picks "Auto".
  const bestVoice = useMemo(() => {
    let best = null;
    for (const v of voices) if (!best || voiceScore(v) > voiceScore(best)) best = v;
    return best;
  }, [voices]);
  // A saved voice may not exist on THIS device (settings are per browser, voices per device):
  // then fall back to the best one instead of the browser's plain default.
  const savedVoiceExists = voices.some((v) => v.voiceURI === voiceURI);
  const activeVoiceURI = (savedVoiceExists && voiceURI) || bestVoice?.voiceURI || "";

  // Keep the refs in step with the latest state (read by the speech callbacks).
  useEffect(() => {
    playingRef.current = playing;
    reducedMotionRef.current = reducedMotion;
    indexRef.current = index;
    rateRef.current = rate;
    pitchRef.current = pitch;
    voiceRef.current = voices.find((v) => v.voiceURI === activeVoiceURI) || null;
  }, [playing, index, rate, pitch, voices, activeVoiceURI, reducedMotion]);

  // Report slide changes (the topic page saves them as "continue from slide N").
  const onSlideChangeRef = useRef(onSlideChange);
  useEffect(() => {
    onSlideChangeRef.current = onSlideChange;
  });
  useEffect(() => {
    onSlideChangeRef.current?.(index);
  }, [index]);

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
    setPitch(Number(loadSetting("pitch")) || 1);
    return () => synth.removeEventListener("voiceschanged", loadVoices);
  }, [supported]);

  // Moves on once BOTH the narration and the drawing of a slide are finished.
  const tryAdvance = useCallback(
    (slideIdx) => {
      if (!playingRef.current || indexRef.current !== slideIdx) return;
      if (narrationDoneRef.current !== slideIdx) return; // still talking
      clearTimeout(advanceTimerRef.current);
      const go = () => {
        if (!playingRef.current || indexRef.current !== slideIdx) return;
        if (narrationDoneRef.current !== slideIdx) return; // already moved on
        narrationDoneRef.current = -1;
        boardDoneRef.current = -1;
        if (slideIdx >= slides.length - 1) {
          setPlaying(false);
          setFinished(true);
        } else {
          sentenceRef.current = { slide: slideIdx + 1, sentence: 0 };
          setSpoken(null);
          setIndex(slideIdx + 1);
        }
      };
      // Drawing done too (or no animation at all) → short pause, then next.
      // Otherwise wait for the drawing to report back, with a safety limit.
      const boardDone = reducedMotionRef.current || boardDoneRef.current === slideIdx;
      advanceTimerRef.current = setTimeout(go, boardDone ? PAUSE_AFTER_SLIDE_MS : MAX_WAIT_FOR_DRAWING_MS);
    },
    [slides.length]
  );

  // Called by the whiteboard when everything on the slide is drawn.
  const handleBoardDone = useCallback(
    (slideIdx) => {
      boardDoneRef.current = slideIdx;
      tryAdvance(slideIdx);
    },
    [tryAdvance]
  );

  // 2) The narrator. Re-runs ONLY when play/pause or the slide changes — not for speed/voice.
  useEffect(() => {
    if (!playing || !supported) return;
    const synth = window.speechSynthesis;
    const runId = ++runIdRef.current;
    const sentences = splitIntoSentences(slide.narration);
    const total = sentences.length;
    // Continue from the sentence we were on (after a pause), or start at the beginning.
    // (sentence === total means "already finished": resuming then just waits for the drawing.)
    let next =
      sentenceRef.current.slide === index ? Math.min(sentenceRef.current.sentence, total) : 0;
    narrationDoneRef.current = -1;

    function speakNextSentence() {
      if (runId !== runIdRef.current) return; // an older run: ignore
      if (next >= total) {
        // Narration done: reveal everything that's left, then advance when drawing finishes.
        setSpoken({ slide: index, sentence: total - 1, total });
        sentenceRef.current = { slide: index, sentence: total }; // a pause now won't repeat anything
        narrationDoneRef.current = index;
        tryAdvance(index);
        return;
      }
      const sentence = next++;
      sentenceRef.current = { slide: index, sentence }; // a pause will resume from here
      const utterance = new SpeechSynthesisUtterance(sentences[sentence]);
      // Read the CURRENT voice and speed from refs, so changes apply from this sentence on.
      const voice = voiceRef.current;
      if (voice) {
        utterance.voice = voice;
        utterance.lang = voice.lang;
      }
      utterance.rate = rateRef.current;
      utterance.pitch = pitchRef.current;
      // When a sentence starts being spoken, the whiteboard draws the matching part.
      utterance.onstart = () => {
        if (runId === runIdRef.current) setSpoken({ slide: index, sentence, total });
      };
      utterance.onend = () => {
        if (runId !== runIdRef.current) return;
        // Some browsers skip "onstart"; make sure this sentence's drawing is revealed anyway.
        setSpoken((prev) =>
          prev && prev.slide === index && prev.sentence >= sentence ? prev : { slide: index, sentence, total }
        );
        speakNextSentence();
      };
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

    // Cleanup: runs on pause, slide change, or leaving the page. Without it, the voice would
    // keep talking after you navigate away.
    return () => {
      // eslint-disable-next-line react-hooks/exhaustive-deps -- bumping the counter is the point: it invalidates this run
      runIdRef.current++;
      clearTimeout(advanceTimerRef.current);
      synth.cancel();
    };
  }, [playing, supported, index, slide, tryAdvance]);

  // 3) Stop talking if the tab is closed or reloaded.
  useEffect(() => {
    if (!supported) return;
    const stop = () => window.speechSynthesis.cancel();
    window.addEventListener("pagehide", stop);
    return () => window.removeEventListener("pagehide", stop);
  }, [supported]);

  // Jump to a slide (Previous/Next buttons, arrow keys). Narration restarts at its first sentence.
  const goTo = useCallback(
    (newIndex) => {
      const target = Math.max(0, Math.min(slides.length - 1, newIndex));
      if (target === indexRef.current) return;
      sentenceRef.current = { slide: target, sentence: 0 };
      narrationDoneRef.current = -1;
      boardDoneRef.current = -1;
      setSpoken(null);
      setIndex(target);
      setFinished(false);
    },
    [slides.length]
  );

  const togglePlay = useCallback(() => {
    setSpeechError("");
    if (finished) {
      // At the end, "Play" means start again from the first slide.
      sentenceRef.current = { slide: 0, sentence: 0 };
      narrationDoneRef.current = -1;
      boardDoneRef.current = -1;
      setSpoken(null);
      setIndex(0);
      setFinished(false);
      setPlaying(true);
      return;
    }
    setPlaying((p) => !p);
  }, [finished]);

  // 4) Keyboard shortcuts: ← → to move, Space to play/pause.
  useEffect(() => {
    function onKey(event) {
      const tag = event.target?.tagName;
      if (["SELECT", "INPUT", "TEXTAREA", "BUTTON", "A"].includes(tag)) return; // don't hijack controls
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

  // How many drawing steps the narration has reached on this slide.
  // Sentence 1 of 4 → first quarter of the steps, and so on (always at least the title).
  const stepCount = buildSteps(slide).length;
  const revealTarget =
    spoken && spoken.slide === index
      ? Math.max(1, Math.ceil(((spoken.sentence + 1) / spoken.total) * stepCount))
      : 0;
  // Show the finished board without animation when not playing (paused, no speech, or the
  // user asked their device for less motion).
  const instant = !playing || !supported || reducedMotion;
  const voiceGroups = useMemo(() => groupVoices(voices), [voices]);

  // "Test voice": say one sample sentence with the chosen voice, speed and pitch.
  function previewVoice() {
    if (!supported || playing) return;
    const synth = window.speechSynthesis;
    synth.cancel();
    const u = new SpeechSynthesisUtterance(PREVIEW_TEXT);
    const voice = voices.find((v) => v.voiceURI === activeVoiceURI);
    if (voice) {
      u.voice = voice;
      u.lang = voice.lang;
    }
    u.rate = rate;
    u.pitch = pitch;
    u.onend = () => setPreviewing(false);
    u.onerror = () => setPreviewing(false);
    setPreviewing(true);
    synth.speak(u);
  }

  // Live caption: the sentence the narrator is saying right now.
  const sentences = splitIntoSentences(slide.narration);
  const caption = playing && spoken && spoken.slide === index ? sentences[spoken.sentence] : null;

  return (
    <div className="player">
      {supported === false && (
        <p className="alert alert-warn" role="status">
          Your browser doesn&apos;t support spoken narration. You can still read the slides
          and their narration text. For voice, try a recent Chrome, Edge, or Safari.
        </p>
      )}

      {/* Slide progress: one segment per slide; click a segment to jump to that slide. */}
      <div className="player-progress" role="group" aria-label="Slides">
        {slides.map((s, i) => (
          <button
            key={i}
            type="button"
            className={i === index ? "current" : i < index ? "done" : ""}
            aria-label={`Slide ${i + 1}: ${s.title}`}
            aria-current={i === index ? "step" : undefined}
            onClick={() => goTo(i)}
          />
        ))}
      </div>

      {/* aria-live tells screen readers to announce the new slide when it changes.
          All AI text is rendered as plain React text, so it can never run as code. */}
      <section className="player-board" aria-live="polite" aria-label={slide.title}>
        {/* key = slide number: a new slide gets a fresh board. Pausing does NOT reset it. */}
        <WhiteboardSlide
          key={index}
          slide={slide}
          slideIndex={index}
          revealTarget={revealTarget}
          instant={instant}
          speed={rate}
          onAllDone={handleBoardDone}
        />
      </section>

      {/* Captions */}
      <div className={`caption-bar ${caption ? "" : "idle"}`} aria-live="off">
        {caption ? (
          <>
            <span className="cc" aria-hidden="true">CC</span>
            <span>{caption}</span>
          </>
        ) : finished ? (
          "Lesson complete. Press replay to watch it again."
        ) : supported === false ? (
          "Narration isn't available in this browser. Open the transcript below to read along."
        ) : playing ? (
          "…"
        ) : (
          "Press play to start the narrated lesson."
        )}
      </div>

      {/* Controls: one rounded bar, whiteboard stays the star. */}
      <div className="controls">
        <div className="controls-group main">
          <button type="button" className="icon-btn" onClick={() => goTo(index - 1)} disabled={index === 0} aria-label="Previous slide">
            <ChevronLeft size={22} />
          </button>
          {supported && (
            <button
              type="button"
              className="play-btn"
              onClick={togglePlay}
              aria-label={playing ? "Pause" : finished ? "Replay lesson" : "Play"}
            >
              {playing ? <Pause size={24} fill="currentColor" /> : finished ? <RotateCcw size={24} /> : <Play size={24} fill="currentColor" style={{ marginLeft: 3 }} />}
            </button>
          )}
          <button type="button" className="icon-btn" onClick={() => goTo(index + 1)} disabled={isLast} aria-label="Next slide">
            <ChevronRight size={22} />
          </button>
          <span className="slide-counter" aria-live="polite">
            {index + 1} / {slides.length}
          </span>
        </div>

        {supported && (
          <div className="controls-group">
            <div className="speed-group" role="group" aria-label="Playback speed">
              {RATES.map((r) => (
                <button
                  key={r}
                  type="button"
                  aria-pressed={rate === r}
                  onClick={() => {
                    setRate(r);
                    saveSetting("rate", String(r));
                  }}
                >
                  {r}×
                </button>
              ))}
            </div>
            {/* Voice settings in a small pop-up (a native <details>: keyboard friendly, no extra code). */}
            <details className="voice-menu">
              <summary className="icon-btn" aria-label="Voice settings">
                <Settings2 size={20} />
              </summary>
              <div className="voice-panel">
                <label htmlFor="voice-select">Narrator voice</label>
                <select
                  id="voice-select"
                  value={voiceURI}
                  onChange={(e) => {
                    setVoiceURI(e.target.value);
                    saveSetting("voiceURI", e.target.value);
                  }}
                >
                  <option value="">Auto (best available{bestVoice ? `: ${voiceLabel(bestVoice)}` : ""})</option>
                  {voiceGroups.map((group) => (
                    <optgroup key={group.label} label={group.label}>
                      {group.voices.map((v) => (
                        <option key={v.voiceURI} value={v.voiceURI}>
                          {voiceLabel(v)} · {v.lang}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
                <span className="tip">{voices.length} voices available on this device.</span>

                <span className="panel-label">Pitch</span>
                <div className="speed-group" role="group" aria-label="Voice pitch">
                  {PITCHES.map((p) => (
                    <button
                      key={p.value}
                      type="button"
                      aria-pressed={pitch === p.value}
                      onClick={() => {
                        setPitch(p.value);
                        saveSetting("pitch", String(p.value));
                      }}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={previewVoice}
                  disabled={playing || previewing}
                  title={playing ? "Pause the lesson to test a voice" : undefined}
                >
                  <Volume2 size={16} /> {previewing ? "Speaking…" : playing ? "Pause to test" : "Test voice"}
                </button>
                <p className="tip">Voice, speed and pitch changes apply from the next sentence.</p>
                {bestVoice && voiceScore(bestVoice) < 6 && (
                  <p className="tip">Tip: Microsoft Edge has the most natural free voices.</p>
                )}
              </div>
            </details>
          </div>
        )}
      </div>

      {/* The full narration as text: for reading along, for deaf users, and for revision. */}
      <details className="transcript" open={supported === false}>
        <summary>Transcript</summary>
        <p>{slide.narration}</p>
      </details>
    </div>
  );
}
