"use client";
// components/study/Quiz.js — multiple-choice quiz: one question at a time, instant feedback
// with an explanation, a final score, and your best score remembered.
import { useState } from "react";
import { ArrowRight, Check, RotateCcw, Trophy, X } from "lucide-react";

const LETTERS = ["A", "B", "C", "D", "E"];

export default function Quiz({ questions, best, onFinish }) {
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState(null); // option index chosen for the current question
  const [correct, setCorrect] = useState(0);
  const [done, setDone] = useState(false);

  const q = questions[index];
  const answered = picked !== null;

  function choose(i) {
    if (answered) return;
    setPicked(i);
    if (i === q.answer) setCorrect((c) => c + 1);
  }

  function next() {
    if (index + 1 < questions.length) {
      setIndex(index + 1);
      setPicked(null);
    } else {
      setDone(true);
      onFinish?.(Math.round((correct / questions.length) * 100));
    }
  }

  function restart() {
    setIndex(0);
    setPicked(null);
    setCorrect(0);
    setDone(false);
  }

  if (done) {
    const score = Math.round((correct / questions.length) * 100);
    return (
      <div className="quiz-result">
        <Trophy size={40} />
        <h3>{score >= 80 ? "Excellent work!" : score >= 50 ? "Good effort!" : "Keep practising!"}</h3>
        <p className="quiz-score">{correct} / {questions.length} correct · {score}%</p>
        {best > 0 && <p className="muted">Your best: {Math.max(best, score)}%</p>}
        <button type="button" className="btn btn-primary" onClick={restart}><RotateCcw size={17} /> Try again</button>
      </div>
    );
  }

  return (
    <div className="quiz">
      <div className="quiz-top">
        <span className="muted">Question {index + 1} of {questions.length}</span>
        <div className="quiz-bar"><span style={{ width: `${(index / questions.length) * 100}%` }} /></div>
      </div>
      <h3 className="quiz-question">{q.question}</h3>
      <ul className="quiz-options">
        {q.options.map((opt, i) => {
          const state = !answered ? "" : i === q.answer ? "right" : i === picked ? "wrong" : "dim";
          return (
            <li key={i}>
              <button type="button" className={`quiz-option ${state}`} onClick={() => choose(i)} disabled={answered}>
                <span className="quiz-letter">{LETTERS[i]}</span>
                <span>{opt}</span>
                {answered && i === q.answer && <Check size={18} className="quiz-mark" />}
                {answered && i === picked && i !== q.answer && <X size={18} className="quiz-mark" />}
              </button>
            </li>
          );
        })}
      </ul>
      {answered && (
        <div className={`quiz-feedback ${picked === q.answer ? "right" : "wrong"}`} role="status">
          <strong>{picked === q.answer ? "Correct." : "Not quite."}</strong> {q.explanation}
        </div>
      )}
      <div className="quiz-actions">
        <button type="button" className="btn btn-primary" onClick={next} disabled={!answered}>
          {index + 1 < questions.length ? "Next question" : "See my score"} <ArrowRight size={17} className="arrow" />
        </button>
      </div>
    </div>
  );
}
