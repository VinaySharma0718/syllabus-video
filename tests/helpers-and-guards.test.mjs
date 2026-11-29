// tests/helpers-and-guards.test.mjs — YouTube links, excerpts, request guards and rate limits.
import { test } from "node:test";
import assert from "node:assert/strict";
import { canonicalYouTube, youTubeId } from "../lib/youtube.js";
import { relevantExcerpt } from "../lib/excerpt.js";
import { isSameOrigin, readJsonLimited } from "../lib/requestGuard.js";
import { rateLimit } from "../lib/rateLimit.js";

const ID = "dQw4w9WgXcQ";

test("canonicalYouTube accepts every common YouTube link form", () => {
  const want = `https://www.youtube.com/watch?v=${ID}`;
  for (const link of [
    `https://www.youtube.com/watch?v=${ID}`,
    `https://youtube.com/watch?v=${ID}&t=42s`,
    `https://m.youtube.com/watch?v=${ID}`,
    `https://youtu.be/${ID}?si=abc`,
    `https://www.youtube.com/shorts/${ID}`,
    `https://www.youtube.com/embed/${ID}`,
    `youtube.com/watch?v=${ID}`, // pasted without https://
  ]) {
    assert.equal(canonicalYouTube(link), want, link);
  }
  assert.equal(youTubeId(want), ID);
});

test("canonicalYouTube rejects look-alikes and other sites", () => {
  for (const link of [
    `https://evil.com/watch?v=${ID}`,
    `https://youtube.com.evil.com/watch?v=${ID}`,
    `javascript:alert(1)`,
    `https://www.youtube.com/watch?v=short`,
    `https://www.youtube.com/channel/abc`,
    "",
  ]) {
    assert.equal(canonicalYouTube(link), null, link);
  }
});

test("relevantExcerpt returns short material unchanged", () => {
  assert.equal(relevantExcerpt("short notes", ["anything"], 100), "short notes");
  assert.equal(relevantExcerpt("", ["x"]), "");
});

test("relevantExcerpt picks the passages about the topic", () => {
  const filler = (n) => Array.from({ length: n }, (_, i) => `Unrelated paragraph ${i} about grading and office hours.`).join("\n\n");
  const doc = `${filler(40)}\n\nPhotosynthesis turns light into chemical energy in chloroplasts.\n\n${filler(40)}`;
  const out = relevantExcerpt(doc, ["Photosynthesis"], 800);
  assert.match(out, /Photosynthesis turns light/);
  assert.ok(out.length <= 800);
});

test("relevantExcerpt still works on text with no blank lines (typical of PDFs)", () => {
  // Regression test: this used to return "" because the whole text was one giant "paragraph".
  const sentences = Array.from({ length: 300 }, (_, i) => `Sentence ${i} is about something else.`);
  sentences[150] = "Mitochondria are the powerhouse of the cell.";
  const out = relevantExcerpt(sentences.join(" "), ["Mitochondria"], 2000);
  assert.match(out, /Mitochondria are the powerhouse/);
  assert.ok(out.length > 0 && out.length <= 2000 + 100);
});

const req = (headers, body) => new Request("http://localhost:3000/api/x", { method: "POST", headers, body });

test("isSameOrigin blocks requests sent by other websites", () => {
  assert.equal(isSameOrigin(req({ host: "localhost:3000", origin: "http://localhost:3000" })), true);
  assert.equal(isSameOrigin(req({ host: "localhost:3000" })), true); // no Origin (e.g. curl)
  assert.equal(isSameOrigin(req({ host: "localhost:3000", origin: "https://evil.com" })), false);
  assert.equal(isSameOrigin(req({ host: "localhost:3000", origin: "not a url" })), false);
});

test("readJsonLimited parses small bodies and refuses big ones", async () => {
  assert.deepEqual(await readJsonLimited(req({}, '{"a":1}'), 100), { a: 1 });
  await assert.rejects(readJsonLimited(req({}, "x".repeat(200)), 100), /too large/);
  await assert.rejects(readJsonLimited(req({ "content-length": "999999" }, "{}"), 100), /too large/);
  await assert.rejects(readJsonLimited(req({}, "{broken"), 100), SyntaxError);
});

test("rateLimit allows `limit` requests per window, per IP", () => {
  const from = (ip) => req({ "x-forwarded-for": ip });
  const opts = { limit: 2, windowMs: 60_000 };
  assert.equal(rateLimit(from("1.1.1.1"), "t", opts).ok, true);
  assert.equal(rateLimit(from("1.1.1.1"), "t", opts).ok, true);
  const third = rateLimit(from("1.1.1.1"), "t", opts);
  assert.equal(third.ok, false);
  assert.ok(third.retryAfter > 0 && third.retryAfter <= 60);
  assert.equal(rateLimit(from("2.2.2.2"), "t", opts).ok, true); // another visitor is unaffected
});
