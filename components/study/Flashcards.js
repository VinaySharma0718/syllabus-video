"use client";
// components/study/Flashcards.js — a recall game with spaced repetition (the "Leitner" method):
// each card sits in box 1 (new/missed), 2 (getting there) or 3 (mastered). Cards you miss come
// back a few cards later; cards you know move up a box. Build a streak by recalling in a row.
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Check, Flame, RotateCcw, Shuffle, Undo2 } from "lucide-react";

export default function Flashcards({ cards, progress, onProgress, signedIn }) {
  // Boxes from saved progress (default: every card in box 1).
  const initialBoxes = useMemo(
    () => cards.map((_, i) => progress?.cards?.[i] || 1),
    [cards, progress]
  );
  const [boxes, setBoxes] = useState(initialBoxes);
  const [deck, setDeck] = useState(() => buildDeck(initialBoxes));
  const [flipped, setFlipped] = useState(false);
  const [streak, setStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(progress?.bestStreak || 0);

  const current = deck[0];
  const mastered = boxes.filter((b) => b === 3).length;

  function answer(knewIt) {
    if (current === undefined) return;
    const nextBoxes = boxes.slice();
    nextBoxes[current] = knewIt ? Math.min(3, boxes[current] + 1) : 1;
    const rest = deck.slice(1);
    // Missed cards come back 3 cards later; known cards leave this round.
    if (!knewIt) rest.splice(Math.min(3, rest.length), 0, current);
    const nextStreak = knewIt ? streak + 1 : 0;
    const nextBest = Math.max(bestStreak, nextStreak);
    setBoxes(nextBoxes);
    setDeck(rest);
    setFlipped(false);
    setStreak(nextStreak);
    setBestStreak(nextBest);
    onProgress?.({
      ...progress,
      cards: nextBoxes,
      bestStreak: nextBest,
      sessions: (progress?.sessions || 0) + (rest.length === 0 ? 1 : 0),
    });
  }

  function newRound(shuffle) {
    setDeck(buildDeck(boxes, shuffle));
    setFlipped(false);
    setStreak(0);
  }

  // Keyboard: Space flips, 1 = again, 2 = got it.
  // The lesson player above also uses Space (play/pause). We listen in the "capture" phase,
  // which runs before the player's listener, and stop the key there, so while the flashcards
  // are open Space flips the card instead of also starting the narration.
  useEffect(() => {
    function onKey(e) {
      if (["INPUT", "SELECT", "TEXTAREA"].includes(e.target?.tagName)) return;
      if (e.key === " ") {
        e.preventDefault();
        e.stopPropagation();
        setFlipped((f) => !f);
      } else if (flipped && (e.key === "1" || e.key === "2")) {
        e.stopPropagation();
        answer(e.key === "2");
      }
    }
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  });

  return (
    <div className="cards">
      <div className="cards-stats">
        <span><strong>{mastered}</strong> / {cards.length} mastered</span>
        <span className={`streak ${streak >= 3 ? "hot" : ""}`}><Flame size={16} /> Streak {streak}</span>
        <span className="muted">Best {bestStreak}</span>
      </div>
      <div className="cards-boxes" aria-hidden="true">
        {[1, 2, 3].map((b) => (
          <div key={b} className={`cards-box box-${b}`}>
            <span>{boxes.filter((x) => x === b).length}</span>
            {b === 1 ? "Learning" : b === 2 ? "Reviewing" : "Mastered"}
          </div>
        ))}
      </div>

      {current === undefined ? (
        <div className="cards-done">
          <h3>{mastered === cards.length ? "Every card mastered!" : "Round complete!"}</h3>
          <p className="muted">
            {mastered === cards.length
              ? "Come back tomorrow for a quick review to make it stick."
              : `${cards.length - mastered} cards still need practice.`}
          </p>
          <div className="quiz-actions" style={{ justifyContent: "center" }}>
            <button type="button" className="btn btn-primary" onClick={() => newRound(false)}><RotateCcw size={17} /> Practise again</button>
            <button type="button" className="btn" onClick={() => newRound(true)}><Shuffle size={17} /> Shuffle</button>
          </div>
        </div>
      ) : (
        <>
          <button
            type="button"
            className={`flashcard ${flipped ? "flipped" : ""}`}
            onClick={() => setFlipped((f) => !f)}
            aria-label={flipped ? "Show question" : "Show answer"}
          >
            <span className="flashcard-inner">
              <span className="flashcard-face front">
                <span className="flashcard-label">Question · box {boxes[current]}</span>
                <span className="flashcard-text">{cards[current].front}</span>
                <span className="flashcard-hint">Tap or press Space to flip</span>
              </span>
              <span className="flashcard-face back">
                <span className="flashcard-label">Answer</span>
                <span className="flashcard-text">{cards[current].back}</span>
              </span>
            </span>
          </button>
          <div className="cards-actions">
            <button type="button" className="btn" onClick={() => answer(false)} disabled={!flipped}>
              <Undo2 size={17} /> Again <kbd>1</kbd>
            </button>
            <button type="button" className="btn btn-primary" onClick={() => answer(true)} disabled={!flipped}>
              <Check size={17} /> Got it <kbd>2</kbd>
            </button>
          </div>
          <p className="muted cards-left">{deck.length} {deck.length === 1 ? "card" : "cards"} left this round</p>
        </>
      )}

      {!signedIn && (
        <p className="cards-note">
          Your progress is saved on this device. <Link href="/signup">Sign up</Link> to keep it on every device.
        </p>
      )}
    </div>
  );
}

// A round: weakest boxes first (box 1, then 2, then 3), optionally shuffled within each box.
function buildDeck(boxes, shuffle = false) {
  const order = boxes.map((b, i) => ({ i, b, r: shuffle ? Math.random() : i }));
  order.sort((a, b) => a.b - b.b || a.r - b.r);
  return order.map((o) => o.i);
}
