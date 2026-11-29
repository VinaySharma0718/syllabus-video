// lib/excerpt.js — picks the parts of a student's uploaded material that are most relevant to
// a topic, so a lesson can be written from THEIR notes without sending the whole thing.
// A simple, fast keyword score is plenty here (no extra AI call, no cost).
const STOP = new Set(
  "the and for with that this from into your their what when where which while about over under than then them they have has had are was were will would could should also only just more most such very each other some any all its our you not but how why who can may".split(" ")
);

function terms(text) {
  return String(text)
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 2 && !STOP.has(w));
}

/** Returns up to `maxChars` of the most relevant passages, in their original order. */
export function relevantExcerpt(content, queries, maxChars = 9000) {
  if (!content) return "";
  if (content.length <= maxChars) return content;

  // Split into ~600-character chunks on paragraph boundaries (small = more precise picks).
  // Text from PDFs often has no blank lines at all, so one "paragraph" can be the whole
  // document. Those are cut further at line breaks, then sentence ends, then every 600 chars;
  // otherwise one giant chunk would be too big to pick and the lesson would lose your notes.
  const pieces = [];
  for (const para of content.split(/\n\s*\n/)) {
    if (para.length <= 600) {
      pieces.push(para);
      continue;
    }
    for (const part of para.split(/\n|(?<=[.!?])\s+/)) {
      for (let i = 0; i < part.length; i += 600) pieces.push(part.slice(i, i + 600));
    }
  }
  const chunks = [];
  let current = "";
  for (const para of pieces) {
    if (current.length + para.length > 600 && current) {
      chunks.push(current);
      current = "";
    }
    current += (current ? "\n\n" : "") + para;
  }
  if (current) chunks.push(current);

  const wanted = new Set(terms(queries.join(" ")));
  const scored = chunks.map((text, index) => {
    const words = terms(text);
    let score = 0;
    for (const w of words) if (wanted.has(w)) score += 1;
    return { index, text, score: score / Math.sqrt(words.length + 1) };
  });

  if (scored.every((c) => c.score === 0)) return content.slice(0, maxChars);

  const picked = [];
  let size = 0;
  for (const c of scored.slice().sort((a, b) => b.score - a.score)) {
    if (c.score === 0 || size + c.text.length > maxChars) continue;
    picked.push(c);
    size += c.text.length;
  }
  return picked
    .sort((a, b) => a.index - b.index)
    .map((c) => c.text)
    .join("\n…\n");
}
