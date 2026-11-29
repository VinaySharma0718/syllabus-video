// tests/validate.test.mjs — the validators are LUMa's main defence against bad or malicious AI
// output, so they get the most tests. Run all tests with:  npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  cleanText, parseJson, validateTopics, validateSlides, validateLessons, validateStudy,
  validateMindmap, validateTopicInput, validateVideoNotes, videoNotesToText,
} from "../lib/validate.js";
import { slide } from "./helpers.mjs";

test("cleanText removes control characters, squashes spaces and caps length", () => {
  assert.equal(cleanText("  a\u0000b \n\n c  ", 50), "ab c");
  assert.equal(cleanText("abcdefgh", 4), "abcd…");
  assert.equal(cleanText(42, 10), "");
  assert.equal(cleanText(null, 10), "");
});

test("parseJson accepts plain JSON and ```json fences, returns null for junk", () => {
  assert.deepEqual(parseJson('{"a":1}'), { a: 1 });
  assert.deepEqual(parseJson('```json\n{"a":1}\n```'), { a: 1 });
  assert.equal(parseJson("not json"), null);
  assert.equal(parseJson(""), null);
});

test("validateTopics keeps good topics, drops junk and duplicates", () => {
  const out = validateTopics({
    course: "Biology",
    topics: [
      { title: "Cells", summary: "What cells are." },
      { title: "cells", summary: "Duplicate, different case." },
      { title: "x", summary: "Too short a title." },
      "not an object",
      { title: "Genetics", summary: 123, extra: "<script>" },
    ],
  });
  assert.equal(out.course, "Biology");
  assert.deepEqual(out.topics, [
    { title: "Cells", summary: "What cells are." },
    { title: "Genetics", summary: "" },
  ]);
  assert.equal(out.topics[1].extra, undefined); // unexpected fields are never copied
});

test("validateTopics rejects wrong shapes and caps the list at 40", () => {
  assert.equal(validateTopics(null), null);
  assert.equal(validateTopics({ topics: "nope" }), null);
  assert.equal(validateTopics({ topics: [] }), null);
  const many = Array.from({ length: 60 }, (_, i) => ({ title: `Topic ${i}`, summary: "" }));
  assert.equal(validateTopics({ course: "", topics: many }).topics.length, 40);
});

test("validateSlides enforces the icon allow-list (no AI-supplied drawings)", () => {
  const out = validateSlides({
    slides: [
      { ...slide(1), icons: ["sun", "<svg onload=alert(1)>", "sun", "not-an-icon"] },
      { ...slide(2), icons: [] },
      slide(3),
    ],
  });
  assert.deepEqual(out.slides[0].icons, ["sun"]); // only allowed names, no duplicates
  assert.deepEqual(out.slides[1].icons, ["lightbulb"]); // fallback when none are valid
});

test("validateSlides needs at least 3 usable slides and keeps at most 8", () => {
  assert.equal(validateSlides({ slides: [slide(1), slide(2)] }), null);
  assert.equal(validateSlides({ slides: [slide(1), { title: "No bullets", narration: "x" }, slide(3)] }), null);
  const ten = Array.from({ length: 10 }, (_, i) => slide(i));
  assert.equal(validateSlides({ slides: ten }).slides.length, 8);
});

test("validateLessons matches lessons by topic name, else by position", () => {
  const data = { lessons: [{ topic: "B", slides: [slide(1), slide(2), slide(3)] }, { topic: "?", slides: [slide(4), slide(5), slide(6)] }] };
  const [a, b] = validateLessons(data, ["A", "B"]);
  assert.equal(b.slides[0].title, "Slide 1"); // found by name
  assert.equal(a.slides[0].title, "Slide 1"); // position 0 fallback
  assert.deepEqual(validateLessons({}, ["A"]), [null]);
});

test("validateTopicInput accepts sensible topic names only", () => {
  assert.equal(validateTopicInput("  Cell  biology "), "Cell biology");
  assert.equal(validateTopicInput("x"), null);
  assert.equal(validateTopicInput("a".repeat(151)), null);
  assert.equal(validateTopicInput({ evil: true }), null);
});

const quizItem = (answer) => ({ question: "Q?", options: ["a", "b", "c", "d"], answer, explanation: "Because." });
const card = { front: "F", back: "B" };
test("validateStudy requires 3+ valid questions and 4+ flashcards", () => {
  const good = { quiz: [quizItem(0), quizItem(1), quizItem(2)], flashcards: [card, card, card, card] };
  const out = validateStudy(good);
  assert.equal(out.quiz.length, 3);
  assert.deepEqual(out.notes, { cheatSheet: [], openNote: [], short: [] }); // missing parts become empty
  assert.equal(validateStudy({ ...good, quiz: [quizItem(0), quizItem(9), quizItem(-1)] }), null); // answers out of range
  assert.equal(validateStudy({ ...good, flashcards: [card] }), null);
});

test("validateMindmap limits depth and keeps only real cross-links", () => {
  const deep = { label: "L5" };
  const tree = {
    label: "Course",
    note: "the centre never keeps a note",
    children: [
      { label: "Theme A", note: "A note", children: [{ label: "Concept", children: [{ label: "Sub", children: [{ label: "Example", children: [deep] }] }] }] },
      { label: "Theme B" },
    ],
    links: [
      { from: "Theme A", to: "Theme B", label: "related" },
      { from: "Theme A", to: "Nowhere" },
      { from: "Theme B", to: "Theme B" },
    ],
  };
  const out = validateMindmap(tree);
  assert.equal(out.note, undefined);
  assert.equal(out.children[0].note, "A note");
  const example = out.children[0].children[0].children[0].children[0];
  assert.equal(example.label, "Example");
  assert.equal(example.children, undefined); // a 5th level is cut off
  assert.deepEqual(out.links, [{ from: "Theme A", to: "Theme B", label: "related" }]);
  assert.equal(validateMindmap({ label: "Lonely" }), null); // needs at least one branch
});

test("validateVideoNotes checks timestamps and turns notes into text", () => {
  const out = validateVideoNotes({
    title: "Lecture",
    summary: "About cells.",
    sections: [
      { start: "3:15", heading: "Intro", points: ["One", "Two"] },
      { start: "soon", heading: "Bad time", points: ["Kept, without a time"] },
      { start: "1:00", heading: "", points: ["dropped: no heading"] },
    ],
  });
  assert.equal(out.sections.length, 2);
  assert.equal(out.sections[1].start, "");
  assert.match(videoNotesToText(out), /\[3:15\] Intro\n- One\n- Two/);
  assert.equal(validateVideoNotes({ sections: [] }), null);
});
