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

// ---------- Study tools: { quiz, flashcards, summary, notes } ----------
// Made in ONE AI request from an existing lesson, then saved, so they cost quota only once.

const SECTION = {
  type: "object",
  properties: { heading: { type: "string" }, points: { type: "array", items: { type: "string" } } },
  required: ["heading", "points"],
};

export const STUDY_SCHEMA = {
  type: "object",
  properties: {
    quiz: {
      type: "array",
      items: {
        type: "object",
        properties: {
          question: { type: "string" },
          options: { type: "array", items: { type: "string" } },
          answer: { type: "integer", description: "0-based index of the correct option" },
          explanation: { type: "string" },
        },
        required: ["question", "options", "answer", "explanation"],
      },
    },
    flashcards: {
      type: "array",
      items: {
        type: "object",
        properties: { front: { type: "string" }, back: { type: "string" } },
        required: ["front", "back"],
      },
    },
    summary: {
      type: "object",
      properties: {
        overview: { type: "string" },
        points: { type: "array", items: { type: "string" } },
        keyTerms: {
          type: "array",
          items: {
            type: "object",
            properties: { term: { type: "string" }, definition: { type: "string" } },
            required: ["term", "definition"],
          },
        },
      },
      required: ["overview", "points", "keyTerms"],
    },
    notes: {
      type: "object",
      properties: {
        cheatSheet: { type: "array", items: SECTION },
        openNote: { type: "array", items: SECTION },
        short: { type: "array", items: { type: "string" } },
      },
      required: ["cheatSheet", "openNote", "short"],
    },
  },
  required: ["quiz", "flashcards", "summary", "notes"],
};

const cleanList = (list, max, len) =>
  Array.isArray(list) ? list.map((x) => cleanText(x, len)).filter(Boolean).slice(0, max) : [];

function cleanSections(list, maxSections, maxPoints, pointLen) {
  if (!Array.isArray(list)) return [];
  return list
    .filter((s) => s && typeof s === "object")
    .map((s) => ({ heading: cleanText(s.heading, 80), points: cleanList(s.points, maxPoints, pointLen) }))
    .filter((s) => s.heading && s.points.length)
    .slice(0, maxSections);
}

/** Returns a cleaned study pack, or null if the essentials (quiz + flashcards) are missing. */
export function validateStudy(data) {
  if (!data || typeof data !== "object") return null;

  const quiz = (Array.isArray(data.quiz) ? data.quiz : [])
    .filter((q) => q && typeof q === "object")
    .map((q) => {
      const options = cleanList(q.options, 5, 150);
      const answer = Number.isInteger(q.answer) ? q.answer : Number.parseInt(q.answer, 10);
      return {
        question: cleanText(q.question, 300),
        options,
        answer,
        explanation: cleanText(q.explanation, 400),
      };
    })
    .filter((q) => q.question && q.options.length >= 2 && q.answer >= 0 && q.answer < q.options.length)
    .slice(0, 10);

  const flashcards = (Array.isArray(data.flashcards) ? data.flashcards : [])
    .filter((c) => c && typeof c === "object")
    .map((c) => ({ front: cleanText(c.front, 150), back: cleanText(c.back, 300) }))
    .filter((c) => c.front && c.back)
    .slice(0, 20);

  if (quiz.length < 3 || flashcards.length < 4) return null;

  const s = data.summary && typeof data.summary === "object" ? data.summary : {};
  const summary = {
    overview: cleanText(s.overview, 600),
    points: cleanList(s.points, 10, 220),
    keyTerms: (Array.isArray(s.keyTerms) ? s.keyTerms : [])
      .filter((k) => k && typeof k === "object")
      .map((k) => ({ term: cleanText(k.term, 60), definition: cleanText(k.definition, 220) }))
      .filter((k) => k.term && k.definition)
      .slice(0, 10),
  };

  const n = data.notes && typeof data.notes === "object" ? data.notes : {};
  const notes = {
    cheatSheet: cleanSections(n.cheatSheet, 8, 8, 200),
    openNote: cleanSections(n.openNote, 10, 10, 320),
    short: cleanList(n.short, 12, 180),
  };

  return { quiz, flashcards, summary, notes };
}

// ---------- Mind map (detailed): { label, children: [...], links: [...] } ----------
// Up to 4 levels under the centre: themes → concepts → sub-concepts → examples/facts.
// Every node may carry a short "note" (explanation shown when you click it).
// "links" are cross-connections between related ideas on different branches.

const mmNode = (children) => ({
  type: "object",
  properties: {
    label: { type: "string" },
    note: { type: "string" },
    ...(children ? { children: { type: "array", items: children } } : {}),
  },
  required: ["label"],
});
const MM_L4 = mmNode(null);
const MM_L3 = mmNode(MM_L4);
const MM_L2 = mmNode(MM_L3);
const MM_L1 = mmNode(MM_L2);
export const MINDMAP_SCHEMA = {
  type: "object",
  properties: {
    label: { type: "string" },
    children: { type: "array", items: MM_L1 },
    links: {
      type: "array",
      items: {
        type: "object",
        properties: { from: { type: "string" }, to: { type: "string" }, label: { type: "string" } },
        required: ["from", "to"],
      },
    },
  },
  required: ["label", "children"],
};

/**
 * Cleans a mind map: at most 4 levels under the centre, short labels and notes, limited fan-out,
 * at most 400 nodes, and cross-links only between labels that really exist in the map.
 */
export function validateMindmap(data) {
  if (!data || typeof data !== "object") return null;
  const LIMITS = [8, 6, 5, 4]; // children allowed at depth 0, 1, 2, 3
  let count = 0;
  const labels = new Set();
  function clean(node, depth) {
    if (!node || typeof node !== "object" || count >= 400) return null;
    const label = cleanText(node.label, depth === 0 ? 70 : 60);
    if (!label) return null;
    count++;
    labels.add(label.toLowerCase());
    const out = { label };
    const note = cleanText(node.note, 200);
    if (note && depth > 0) out.note = note;
    if (depth < 4 && Array.isArray(node.children)) {
      const kids = node.children.map((c) => clean(c, depth + 1)).filter(Boolean).slice(0, LIMITS[depth]);
      if (kids.length) out.children = kids;
    }
    return out;
  }
  const root = clean(data, 0);
  if (!root || !root.children?.length) return null;
  const links = (Array.isArray(data.links) ? data.links : [])
    .filter((l) => l && typeof l === "object")
    .map((l) => ({ from: cleanText(l.from, 60), to: cleanText(l.to, 60), label: cleanText(l.label, 40) }))
    .filter((l) => l.from && l.to && l.from !== l.to && labels.has(l.from.toLowerCase()) && labels.has(l.to.toLowerCase()))
    .slice(0, 10);
  if (links.length) root.links = links;
  return root;
}

/** What one AI request returns when building a course from uploaded resources. */
export const RESOURCE_COURSE_SCHEMA = {
  type: "object",
  properties: {
    course: TOPICS_SCHEMA.properties.course,
    topics: TOPICS_SCHEMA.properties.topics,
    mindmap: MINDMAP_SCHEMA,
  },
  required: ["course", "topics", "mindmap"],
};

// ---------- Study notes from a video: { title, summary, sections: [{ start, heading, points }] } ----------

export const VIDEO_NOTES_SCHEMA = {
  type: "object",
  properties: {
    title: { type: "string" },
    summary: { type: "string" },
    sections: {
      type: "array",
      items: {
        type: "object",
        properties: {
          start: { type: "string", description: "Timestamp where this part starts, like 3:15" },
          heading: { type: "string" },
          points: { type: "array", items: { type: "string" } },
        },
        required: ["start", "heading", "points"],
      },
    },
  },
  required: ["title", "summary", "sections"],
};

/** Cleans video notes; timestamps must look like m:ss or h:mm:ss. */
export function validateVideoNotes(data) {
  if (!data || typeof data !== "object" || !Array.isArray(data.sections)) return null;
  const sections = data.sections
    .filter((s) => s && typeof s === "object")
    .map((s) => ({
      start: /^\d{1,2}(:\d{2}){1,2}$/.test(String(s.start || "").trim()) ? String(s.start).trim() : "",
      heading: cleanText(s.heading, 100),
      points: cleanList(s.points, 15, 400),
    }))
    .filter((s) => s.heading && s.points.length)
    .slice(0, 40);
  if (!sections.length) return null;
  return { title: cleanText(data.title, 150), summary: cleanText(data.summary, 1200), sections };
}

/** Video notes as plain text (stored privately so lessons can be written from the video). */
export function videoNotesToText(notes) {
  return [
    `Video: ${notes.title}`,
    `Summary: ${notes.summary}`,
    ...notes.sections.map((s) => `\n[${s.start || "?"}] ${s.heading}\n- ${s.points.join("\n- ")}`),
  ].join("\n");
}
