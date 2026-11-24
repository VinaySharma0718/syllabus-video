// lib/validate.js — checks that data has exactly the shape we expect, and cleans it.
// Why: AI output is untrusted. Even with "JSON only" instructions it can return broken
// JSON, extra fields, giant strings, or text a prompt-injection attack slipped in.
// We copy ONLY the fields we expect, with length limits, and throw everything else away.
// (No "server-only" here: these are plain functions with no secrets.)

import { ICON_NAMES } from "./iconNames.js";

// Characters that should never appear in display text (invisible control characters).
const CONTROL_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

/** Turn any value into a clean, trimmed, length-limited string ("" if it isn't a string). */
export function cleanText(value, maxLength) {
  if (typeof value !== "string") return "";
  const text = value.replace(CONTROL_CHARS, "").replace(/\s+/g, " ").trim();
  return text.length > maxLength ? text.slice(0, maxLength).trimEnd() + "…" : text;
}

/** Parse the AI's reply as JSON. Returns null instead of crashing if it isn't valid JSON. */
export function parseJson(text) {
  // Some models wrap JSON in ```json fences even when told not to; strip them.
  const stripped = String(text).trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  try {
    return JSON.parse(stripped);
  } catch {
    return null;
  }
}

// ---------- Topics: { course, topics: [{ title, summary }] } ----------

export const TOPICS_SCHEMA = {
  type: "object",
  properties: {
    course: { type: "string", description: "Course name, or empty string if unknown" },
    topics: {
      type: "array",
      items: {
        type: "object",
        properties: {
          title: { type: "string", description: "Short topic name, max 10 words" },
          summary: { type: "string", description: "One sentence on what the topic covers" },
        },
        required: ["title", "summary"],
      },
    },
  },
  required: ["course", "topics"],
};

/** Returns a cleaned { course, topics } object, or null if the shape is wrong. */
export function validateTopics(data) {
  if (!data || typeof data !== "object" || !Array.isArray(data.topics)) return null;

  const seen = new Set();
  const topics = [];
  for (const item of data.topics) {
    if (!item || typeof item !== "object") continue; // skip junk entries
    const title = cleanText(item.title, 120);
    if (title.length < 2) continue;
    const dedupeKey = title.toLowerCase();
    if (seen.has(dedupeKey)) continue; // skip duplicates
    seen.add(dedupeKey);
    topics.push({ title, summary: cleanText(item.summary, 300) });
    if (topics.length >= 40) break; // a hard cap on list size
  }
  if (topics.length === 0) return null;
  return { course: cleanText(data.course, 150), topics };
}

// ---------- Slides: { slides: [{ title, bullets[], narration }] } ----------

export const SLIDES_SCHEMA = {
  type: "object",
  properties: {
    slides: {
      type: "array",
      minItems: 5,
      maxItems: 8,
      items: {
        type: "object",
        properties: {
          title: { type: "string" },
          bullets: { type: "array", items: { type: "string" }, minItems: 2, maxItems: 5 },
          narration: { type: "string" },
          // 1–3 drawing names. The allowed list is in the prompt (it's too long for the
          // schema itself — Gemini rejects schemas that big). validateSlides() enforces it.
          icons: {
            type: "array",
            items: { type: "string" },
            minItems: 1,
            maxItems: 3,
          },
          // A short, punchy caption shown big at the bottom, like in explainer videos.
          highlight: { type: "string", description: "2 to 4 word key phrase" },
        },
        required: ["title", "bullets", "narration", "icons", "highlight"],
      },
    },
  },
  required: ["slides"],
};

const ALLOWED_ICONS = new Set(ICON_NAMES);

/** Returns a cleaned { slides } object, or null if the shape is wrong. */
export function validateSlides(data) {
  if (!data || typeof data !== "object" || !Array.isArray(data.slides)) return null;

  const slides = [];
  for (const item of data.slides) {
    if (!item || typeof item !== "object") continue;
    const title = cleanText(item.title, 120);
    const narration = cleanText(item.narration, 1500);
    const bullets = Array.isArray(item.bullets)
      ? item.bullets.map((b) => cleanText(b, 200)).filter(Boolean).slice(0, 6)
      : [];
    // A slide is only usable if it has a title, something to show, and something to say.
    if (!title || bullets.length === 0 || !narration) continue;
    // Keep only icon names on our allow-list (no duplicates, max 3). Fallback: a lightbulb.
    const icons = Array.isArray(item.icons)
      ? [...new Set(item.icons.filter((n) => typeof n === "string" && ALLOWED_ICONS.has(n)))].slice(0, 3)
      : [];
    if (icons.length === 0) icons.push("lightbulb");
    const highlight = cleanText(item.highlight, 40);
    slides.push({ title, bullets, narration, icons, highlight });
    if (slides.length >= 8) break;
  }
  // We ask for 5–8. Accept 3+ so one bad slide doesn't throw away an otherwise good lesson.
  if (slides.length < 3) return null;
  return { slides };
}

// ---------- User input: the topic name sent to /api/slides ----------

/** Returns a clean topic string, or null if the input is not acceptable. */
export function validateTopicInput(value, maxLength = 150) {
  if (typeof value !== "string") return null;
  const cleaned = value.replace(CONTROL_CHARS, "").replace(/\s+/g, " ").trim();
  if (cleaned.length < 2 || cleaned.length > maxLength) return null;
  return cleaned;
}

// ---------- Several lessons in one AI request: { lessons: [{ topic, slides }] } ----------
// The free AI quota counts REQUESTS, not size, so asking for two lessons at once (the topic
// you opened + the next one) makes the same quota go roughly twice as far.

export const LESSONS_SCHEMA = {
  type: "object",
  properties: {
    lessons: {
      type: "array",
      minItems: 1,
      maxItems: 2,
      items: {
        type: "object",
        properties: {
          topic: { type: "string", description: "The topic name exactly as given" },
          slides: SLIDES_SCHEMA.properties.slides,
        },
        required: ["topic", "slides"],
      },
    },
  },
  required: ["lessons"],
};

/**
 * Matches the AI's lessons to the topics we asked for (by name, else by position) and validates
 * each. Returns an array the same length as `topics`: a { slides } object, or null if missing/bad.
 */
export function validateLessons(data, topics) {
  const list = data && typeof data === "object" && Array.isArray(data.lessons) ? data.lessons : [];
  const norm = (s) => (typeof s === "string" ? s.toLowerCase().replace(/\s+/g, " ").trim() : "");
  return topics.map((topic, i) => {
    const byName = list.find((l) => l && norm(l.topic) === norm(topic));
    const candidate = byName || list[i];
    return candidate && typeof candidate === "object" ? validateSlides({ slides: candidate.slides }) : null;
  });
}
