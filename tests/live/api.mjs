// tests/live/api.mjs — HTTP-level tests of LUMa's API routes and security headers. None of these reach Gemini
// (every request is refused before the AI step), so they cost no AI quota.
// Run with the app running (npm run build && npm start), then:  node tests/live/api.mjs
const B = process.argv[2] || "http://localhost:3000";
let pass = 0, fail = 0;
const results = [];
async function t(name, fn) {
  try { const note = await fn(); results.push(`PASS  ${name}${note ? ` — ${note}` : ""}`); pass++; }
  catch (e) { results.push(`FAIL  ${name} — ${e.message}`); fail++; }
}
const ok = (c, m) => { if (!c) throw new Error(m); };
let ipN = 0; // a different (test-only) visitor address per request, so the rate limiter doesn't mix tests up
const post = (path, body, headers = {}) => fetch(B + path, { method: "POST", body, headers: { "X-Forwarded-For": `198.51.100.${++ipN}`, ...headers } });
const json = (o) => JSON.stringify(o);
const J = { "Content-Type": "application/json" };

await t("security headers on every page", async () => {
  const r = await fetch(B + "/");
  const h = r.headers;
  ok(h.get("x-content-type-options") === "nosniff", "nosniff");
  ok(h.get("x-frame-options") === "DENY", "frame");
  ok(/frame-ancestors 'none'/.test(h.get("content-security-policy") || ""), "csp");
  ok(h.get("strict-transport-security"), "hsts");
  ok(h.get("cross-origin-opener-policy") === "same-origin", "coop");
  ok(!h.get("x-powered-by"), "x-powered-by leaks the framework");
  return "nosniff, DENY, CSP, HSTS, COOP, no X-Powered-By";
});
for (const p of ["/", "/upload", "/resources", "/topics?s=x", "/topic?s=x&t=0", "/history", "/explore", "/account", "/admin", "/login", "/signup"]) {
  await t(`page ${p} returns 200`, async () => { const r = await fetch(B + p); ok(r.status === 200, `status ${r.status}`); });
}
await t("unknown page returns 404", async () => { const r = await fetch(B + "/nope"); ok(r.status === 404, `status ${r.status}`); });
await t("LUMa icons served (favicon.ico, icon.svg, apple-icon.png)", async () => {
  for (const p of ["/favicon.ico", "/icon.svg", "/apple-icon.png"]) { const r = await fetch(B + p); ok(r.status === 200, `${p} ${r.status}`); }
  const html = await (await fetch(B + "/")).text();
  ok(html.includes('href="/icon.svg') && html.includes("apple-icon.png"), "icon links missing from <head>");
});
await t("the Gemini key never appears in a page", async () => {
  const html = await (await fetch(B + "/")).text();
  ok(!/AIza[0-9A-Za-z_-]{20,}/.test(html), "a Google API key pattern was found in the HTML");
});

for (const route of ["topics", "slides", "study", "mindmap", "resources", "video"]) {
  await t(`/api/${route} refuses other websites (CSRF)`, async () => {
    const r = await post(`/api/${route}`, "{}", { ...J, Origin: "https://evil.example" });
    ok(r.status === 403, `status ${r.status}`);
  });
  await t(`/api/${route} refuses GET`, async () => { const r = await fetch(`${B}/api/${route}`); ok(r.status === 405, `status ${r.status}`); });
}

await t("/api/topics: no file → 400", async () => { const r = await post("/api/topics", new FormData()); ok(r.status === 400, `status ${r.status}`); });
await t("/api/topics: not multipart → 400", async () => { const r = await post("/api/topics", "{}", J); ok(r.status === 400, `status ${r.status}`); });
await t("/api/topics: fake PDF (wrong bytes) → 415", async () => {
  const f = new FormData(); f.append("file", new Blob(["MZ this is not a pdf"], { type: "application/pdf" }), "x.pdf");
  const r = await post("/api/topics", f); ok(r.status === 415, `status ${r.status}`);
  return (await r.json()).error;
});
await t("/api/topics: wrong type → 415", async () => {
  const f = new FormData(); f.append("file", new Blob(["%PDF-1.4"], { type: "image/png" }), "x.png");
  const r = await post("/api/topics", f); ok(r.status === 415, `status ${r.status}`);
});
await t("/api/topics: over 4 MB → 413", async () => {
  const f = new FormData(); f.append("file", new Blob([new Uint8Array(4.2 * 1024 * 1024)], { type: "application/pdf" }), "big.pdf");
  const r = await post("/api/topics", f); ok(r.status === 413, `status ${r.status}`);
});
await t("/api/topics: empty file → 400", async () => {
  const f = new FormData(); f.append("file", new Blob([], { type: "application/pdf" }), "e.pdf");
  const r = await post("/api/topics", f); ok(r.status === 400, `status ${r.status}`);
});

await t("/api/slides: wrong content type → 415", async () => { const r = await post("/api/slides", "topic=x", { "Content-Type": "text/plain" }); ok(r.status === 415, `status ${r.status}`); });
await t("/api/slides: body over 2 KB → 413", async () => { const r = await post("/api/slides", json({ topic: "x".repeat(3000) }), J); ok(r.status === 413, `status ${r.status}`); });
await t("/api/slides: broken JSON → 400", async () => { const r = await post("/api/slides", "{oops", J); ok(r.status === 400, `status ${r.status}`); });
await t("/api/slides: 3 topics → 400", async () => { const r = await post("/api/slides", json({ topics: ["Aa", "Bb", "Cc"] }), J); ok(r.status === 400, `status ${r.status}`); });
await t("/api/slides: 1-character topic → 400", async () => { const r = await post("/api/slides", json({ topic: "x" }), J); ok(r.status === 400, `status ${r.status}`); });
await t("/api/slides: topic that isn't text → 400", async () => { const r = await post("/api/slides", json({ topic: { $gt: "" } }), J); ok(r.status === 400, `status ${r.status}`); });
await t("/api/study: invalid lesson → 400", async () => { const r = await post("/api/study", json({ topic: "Cells", slides: [{ title: "x" }] }), J); ok(r.status === 400, `status ${r.status}`); });
await t("/api/study: body over 60 KB → 413", async () => { const r = await post("/api/study", json({ topic: "Cells", slides: "x".repeat(70000) }), J); ok(r.status === 413, `status ${r.status}`); });
await t("/api/mindmap: no topics → 400", async () => { const r = await post("/api/mindmap", json({ course: "C", topics: [] }), J); ok(r.status === 400, `status ${r.status}`); });
await t("/api/resources: guests must log in → 401", async () => { const r = await post("/api/resources", json({ paths: ["a"] }), J); ok(r.status === 401, `status ${r.status}`); });
await t("/api/resources: forged login token → 401", async () => {
  const r = await post("/api/resources", json({ paths: ["a"] }), { ...J, Authorization: "Bearer " + "x".repeat(40) });
  ok(r.status === 401, `status ${r.status}`);
});
await t("/api/video: guests must log in → 401", async () => { const r = await post("/api/video", json({ source: "youtube", url: "https://youtu.be/dQw4w9WgXcQ" }), J); ok(r.status === 401, `status ${r.status}`); });

await t("rate limit: /api/topics answers 429 after 5 tries in 10 minutes", async () => {
  // Each refused-before-AI upload still counts toward the per-visitor rate limit.
  let last;
  for (let i = 0; i < 8; i++) {
    const f = new FormData(); f.append("file", new Blob(["nope"], { type: "application/pdf" }), "x.pdf");
    last = await post("/api/topics", f, { "X-Forwarded-For": "203.0.113.77" });
    if (last.status === 429) return `blocked on try ${i + 1}, Retry-After ${last.headers.get("retry-after")}s`;
  }
  throw new Error(`never limited (last status ${last.status})`);
});

console.log(results.join("\n"));
console.log(`\n${pass}/${pass + fail} API checks passed`);
