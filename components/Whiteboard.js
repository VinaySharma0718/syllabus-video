"use client";
// components/Whiteboard.js — draws ONE slide like a whiteboard explainer video:
// the title is hand-written, icons are drawn stroke by stroke, bullets are written,
// then a big caption pops in. A marker pen follows whatever is being drawn.
//
// How it works: a slide is turned into a list of "steps" (title, icon, icon, bullet, ...).
// The parent (SlidePlayer) says how many steps may be shown so far (revealTarget), based on
// how far the narration has got. We animate those steps one after another.
// Every step is always laid out (just invisible until drawn), so nothing jumps around.

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ICONS } from "./icons";

// Marker colours used for the drawings, in turn.
const MARKERS = ["#111111", "#2f7fc1", "#111111", "#2f7fc1"]; // LUMa ink black + marker blue

/** Turn a slide into the ordered list of things to draw. */
export function buildSteps(slide) {
  const icons = Array.isArray(slide.icons) ? slide.icons : [];
  return [
    { type: "title", text: slide.title },
    ...icons.map((name, i) => ({ type: "icon", name, color: MARKERS[(i + 1) % MARKERS.length] })),
    ...slide.bullets.map((text) => ({ type: "bullet", text })),
    ...(slide.highlight ? [{ type: "caption", text: slide.highlight }] : []),
  ];
}

/**
 * props.slide         { title, bullets, icons, highlight }
 * props.revealTarget  how many steps the narration has reached
 * props.instant       true = show everything at once, no animation (paused, no speech, etc.)
 * props.slideIndex    this slide's number (passed back in onAllDone)
 * props.onAllDone     called when everything on the slide is visible
 * props.speed         narration speed (0.75–1.5): drawing speeds up/slows down to match
 * props.shown         when instant: how many steps to show (default: all). The player uses it to
 *                     freeze the board where the narration paused, instead of jumping ahead.
 * props.initialDone   steps already on the board when it appears (after seeking mid-slide)
 */
export default function WhiteboardSlide({ slide, slideIndex, revealTarget, instant, onAllDone, speed = 1, shown, initialDone = 0 }) {
  const steps = useMemo(() => buildSteps(slide), [slide]);
  // How many steps have FINISHED drawing (kept while paused, so Play continues from there).
  const [doneCount, setDoneCount] = useState(() => Math.min(initialDone, steps.length));
  const boardRef = useRef(null);
  const penRef = useRef(null);

  // When playback (re)starts, anything the narration already covered is shown straight away,
  // so resuming after a pause continues the drawing instead of redrawing the whole slide.
  // (Adjusting state while rendering, when a prop changes, is the React-recommended pattern.)
  const [wasInstant, setWasInstant] = useState(instant);
  if (wasInstant !== instant) {
    setWasInstant(instant);
    if (!instant) setDoneCount((c) => Math.max(c, Math.min(revealTarget, steps.length)));
  }

  const target = instant ? Math.min(shown ?? steps.length, steps.length) : Math.min(revealTarget, steps.length);
  const active = !instant && doneCount < target ? doneCount : -1; // step being drawn now, or -1
  const allVisible = instant || doneCount >= steps.length;

  // Drawing pace: follows the narration speed, and speeds up when the drawing has fallen
  // behind the voice (more than one step waiting), so the board keeps up with the narrator.
  // It's a ref, read on every animation frame, so a change applies smoothly mid-stroke.
  const backlog = target - doneCount;
  const paceRef = useRef(1);
  useEffect(() => {
    paceRef.current = speed * (backlog > 2 ? 2 : backlog > 1 ? 1.5 : 1);
  }, [speed, backlog]);

  // Tell the player when the whole slide is on the board (it then moves to the next slide).
  const onAllDoneRef = useRef(onAllDone);
  useEffect(() => {
    onAllDoneRef.current = onAllDone;
  });
  useEffect(() => {
    // Only a finished ANIMATED drawing counts. (While paused everything is shown instantly,
    // which must not count, or resuming could skip ahead before the drawing really finished.)
    // "instant" is listed so this fires again when you resume on an already-finished board.
    if (allVisible && !instant) onAllDoneRef.current?.(slideIndex);
  }, [allVisible, instant, slideIndex]);

  // Moves the marker pen so its tip sits at a point on the screen (clientX/clientY).
  function movePen(x, y) {
    const board = boardRef.current;
    const pen = penRef.current;
    if (!board || !pen) return;
    const rect = board.getBoundingClientRect();
    // The pen picture's tip is at (4, 86) inside its 90×90 box, so shift by that much.
    pen.style.transform = `translate(${x - rect.left - 4}px, ${y - rect.top - 86}px)`;
    pen.style.opacity = "1";
  }

  // Hide the pen whenever nothing is being drawn.
  useEffect(() => {
    if (active === -1 && penRef.current) penRef.current.style.opacity = "0";
  }, [active]);

  // Each step reports "finished" with its own index, so a late or duplicate report is ignored.
  const finish = (i) => () => setDoneCount((c) => (c === i ? i + 1 : c));
  const stateOf = (i) => (instant ? (i < target ? "done" : "hidden") : i < doneCount ? "done" : i === active ? "active" : "hidden");

  const titleIndex = 0;
  const iconSteps = steps.map((s, i) => ({ ...s, i })).filter((s) => s.type === "icon");
  const bulletSteps = steps.map((s, i) => ({ ...s, i })).filter((s) => s.type === "bullet");
  const captionStep = steps.map((s, i) => ({ ...s, i })).find((s) => s.type === "caption");

  return (
    <div className="wb-board" ref={boardRef}>
      <h2 className="wb-title">
        <WriteText
          text={slide.title}
          state={stateOf(titleIndex)}
          onDone={finish(titleIndex)}
          movePen={movePen}
          pace={paceRef}
        />
      </h2>

      {iconSteps.length > 0 && (
        <div className="wb-icons" aria-hidden="true">
          {iconSteps.map((s) => (
            <DrawIcon
              key={s.i}
              name={s.name}
              color={s.color}
              state={stateOf(s.i)}
              onDone={finish(s.i)}
              movePen={movePen}
              pace={paceRef}
            />
          ))}
        </div>
      )}

      <ul className="wb-bullets">
        {bulletSteps.map((s) => (
          <li key={s.i} style={{ visibility: stateOf(s.i) === "hidden" ? "hidden" : "visible" }}>
            <WriteText text={s.text} state={stateOf(s.i)} onDone={finish(s.i)} movePen={movePen} pace={paceRef} />
          </li>
        ))}
      </ul>

      {captionStep && (
        <Caption text={captionStep.text} state={stateOf(captionStep.i)} onDone={finish(captionStep.i)} />
      )}

      {/* The marker pen: an original, simple drawing (tip at the bottom-left). */}
      <svg ref={penRef} className="wb-pen" width="90" height="90" viewBox="0 0 90 90" aria-hidden="true">
        <g transform="rotate(-45 4 86)">
          <polygon points="4,86 17,80 17,92" fill="#111111" />
          <rect x="17" y="78" width="12" height="16" fill="#ffffff" stroke="#111111" strokeWidth="1.5" />
          <rect x="29" y="76" width="56" height="20" rx="5" fill="#A8D4F5" stroke="#111111" strokeWidth="1.5" />
          <rect x="70" y="76" width="15" height="20" rx="5" fill="#111111" />
        </g>
      </svg>
    </div>
  );
}

/** Writes text letter by letter, with the pen at the end of the written part. */
function WriteText({ text, state, onDone, movePen, pace }) {
  const [shown, setShown] = useState(state === "done" ? text.length : 0);
  const caretRef = useRef(null);
  const onDoneRef = useRef(onDone);
  const movePenRef = useRef(movePen);
  // Keep the latest callbacks without restarting the animation when the parent redraws.
  useEffect(() => {
    onDoneRef.current = onDone;
    movePenRef.current = movePen;
  });

  useEffect(() => {
    if (state !== "active") return;
    // Roughly 35 ms per letter, but never shorter than 0.5 s or longer than 1.6 s.
    const duration = Math.min(1600, Math.max(500, text.length * 35));
    let progress = 0;
    let last = performance.now();
    let frame;
    function tick(now) {
      // Advance by the time since the last frame × the current pace (so pace can change live).
      progress = Math.min(1, progress + ((now - last) / duration) * (pace?.current || 1));
      last = now;
      setShown(Math.round(progress * text.length));
      const caret = caretRef.current;
      if (caret) {
        const r = caret.getBoundingClientRect();
        movePenRef.current(r.left, r.bottom - 4);
      }
      if (progress < 1) frame = requestAnimationFrame(tick);
      else onDoneRef.current();
    }
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame); // stop if the slide changes mid-way
  }, [state, text, pace]);

  const count = state === "done" ? text.length : state === "hidden" ? 0 : shown;
  return (
    <>
      {text.slice(0, count)}
      <span ref={caretRef} />
      {/* The unwritten rest is invisible but still takes up space, so lines don't jump. */}
      <span className="wb-invisible">{text.slice(count)}</span>
    </>
  );
}

/** Draws an icon stroke by stroke, with the pen following the line being drawn. */
function DrawIcon({ name, color, state, onDone, movePen, pace }) {
  const Icon = ICONS[name] || ICONS.lightbulb;
  const svgRef = useRef(null);
  const onDoneRef = useRef(onDone);
  const movePenRef = useRef(movePen);
  useEffect(() => {
    onDoneRef.current = onDone;
    movePenRef.current = movePen;
  });

  // useLayoutEffect runs before the browser paints, so the icon never flashes fully drawn.
  useLayoutEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    // Every line, circle, rectangle... inside the icon. Each can tell us its length.
    const parts = [...svg.querySelectorAll("path, line, polyline, polygon, circle, rect, ellipse")];
    const lengths = parts.map((p) => (typeof p.getTotalLength === "function" ? p.getTotalLength() : 0));

    if (state !== "active") {
      // Done: show normally. Hidden: the wrapper is invisible, nothing to do.
      parts.forEach((p) => {
        p.style.strokeDasharray = "";
        p.style.strokeDashoffset = "";
      });
      return;
    }

    // The trick behind "drawing" a line: make its dash exactly as long as the line, then
    // slide the dash into view. dashoffset = length means hidden; 0 means fully drawn.
    parts.forEach((p, i) => {
      p.style.strokeDasharray = `${lengths[i]}`;
      p.style.strokeDashoffset = `${lengths[i]}`;
    });
    const total = lengths.reduce((a, b) => a + b, 0) || 1;
    const duration = 1300; // ms per icon at normal pace
    let progress = 0;
    let last = performance.now();
    let frame;

    function tick(now) {
      progress = Math.min(1, progress + ((now - last) / duration) * (pace?.current || 1));
      last = now;
      let remaining = progress * total; // how much "ink" has been used so far
      for (let i = 0; i < parts.length; i++) {
        const drawn = Math.max(0, Math.min(lengths[i], remaining));
        parts[i].style.strokeDashoffset = `${lengths[i] - drawn}`;
        // Put the pen at the point currently being drawn.
        if (remaining > 0 && remaining <= lengths[i] && parts[i].getPointAtLength) {
          const pt = parts[i].getPointAtLength(drawn);
          const m = parts[i].getScreenCTM();
          if (m) {
            const screen = new DOMPoint(pt.x, pt.y).matrixTransform(m);
            movePenRef.current(screen.x, screen.y);
          }
        }
        remaining -= lengths[i];
      }
      if (progress < 1) frame = requestAnimationFrame(tick);
      else onDoneRef.current();
    }
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [state, pace]);

  return (
    <span className="wb-icon" style={{ visibility: state === "hidden" ? "hidden" : "visible" }}>
      <Icon ref={svgRef} color={color} strokeWidth={1.6} absoluteStrokeWidth={false} />
    </span>
  );
}

/** The big punchy caption at the bottom. It "pops" in instead of being written. */
function Caption({ text, state, onDone }) {
  const onDoneRef = useRef(onDone);
  useEffect(() => {
    onDoneRef.current = onDone;
  });
  useEffect(() => {
    if (state !== "active") return;
    const t = setTimeout(() => onDoneRef.current(), 450); // length of the pop animation
    return () => clearTimeout(t);
  }, [state]);

  const words = text.split(" ");
  const last = words.pop();
  return (
    <p
      className={`wb-caption ${state === "active" ? "wb-pop" : ""}`}
      style={{ visibility: state === "hidden" ? "hidden" : "visible" }}
    >
      {/* Like explainer videos: the last word stands out with a blue marker underline. */}
      {words.length > 0 && <span>{words.join(" ")} </span>}
      <span className="wb-caption-accent">{last}</span>
    </p>
  );
}
