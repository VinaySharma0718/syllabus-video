// tests/live/e2e.mjs — end-to-end test of LUMa in headless Chrome, as a guest: every page, and
// the full upload → topics → mind map → lesson → study tools → library flow.
// It makes about 4 REAL Gemini requests and uses 3 of the 5 daily guest lessons, so restart the
// server (which resets the in-memory guest allowance) before running it a second time.
// Run with the app running (npm run build && npm start), then:  node tests/live/e2e.mjs
import { writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { launch, sleep, FAKE_SPEECH } from "./cdp.mjs";
import { makePdf } from "../helpers.mjs";

const B = process.argv[2] || "http://localhost:3000";
const results = [];
let pass = 0, fail = 0;
async function t(name, fn) {
  const before = b.errors.length;
  try {
    const note = await fn();
    const errs = b.errors.slice(before);
    if (errs.length) throw new Error("browser errors: " + errs.join(" | "));
    results.push(`PASS  ${name}${note ? ` — ${note}` : ""}`); pass++;
  } catch (e) { results.push(`FAIL  ${name} — ${e.message}`); fail++; }
  console.log(results.at(-1));
}
const ok = (c, m) => { if (!c) throw new Error(m); };

const b = await launch({ width: 1280, height: 900 });
await b.send("Page.addScriptToEvaluateOnNewDocument", { source: FAKE_SPEECH + "; window.print = () => { window.__printed = (window.__printed || 0) + 1; };" });
const noOverflow = () => b.ev("document.documentElement.scrollWidth <= window.innerWidth + 1");

// ---------- static pages ----------
await t("landing page renders with LUMa favicon", async () => {
  await b.go(B + "/", 1000);
  ok(await b.waitFor(`document.querySelector("h1")?.textContent.includes("reimagined")`, 15000), "hero missing");
  ok(await b.ev(`!!document.querySelector('link[rel="icon"][href*="icon.svg"]')`), "icon.svg link missing");
  for (const id of ["how-it-works", "what-you-get", "features", "faq"]) ok(await b.ev(`!!document.getElementById("${id}")`), `#${id} missing`);
  ok(await b.ev(`document.querySelectorAll(".faq details").length`) === 6, "FAQ count");
  ok(await noOverflow(), "horizontal overflow");
  return `title "${await b.ev("document.title")}"`;
});
await t("FAQ answers open on click", async () => {
  await b.ev(`document.querySelector(".faq summary").click()`);
  ok(await b.ev(`document.querySelector(".faq details").open`), "did not open");
});
await t("header links go to the right places", async () => {
  const hrefs = await b.ev(`[...document.querySelectorAll(".nav-links a")].map(a => a.getAttribute("href")).join(" ")`);
  ok(hrefs.includes("/#how-it-works") && hrefs.includes("/explore"), hrefs);
  return hrefs;
});
await t("login page shows the form", async () => {
  await b.go(B + "/login");
  ok(await b.ev(`!!document.querySelector('input[type=email]') && !!document.querySelector('input[type=password]')`), "no form");
  ok(await b.ev(`document.title`) === "Log in — LUMa", "title");
});
await t("sign-up page requires 8+ character passwords", async () => {
  await b.go(B + "/signup");
  ok(await b.ev(`document.querySelector('input[type=password]').minLength === 8`), "minLength");
  await b.click(`button[aria-label="Show password"]`);
  ok(await b.waitFor(`document.querySelector('input[autocomplete="new-password"]').type === "text"`, 2000), "show password toggle");
});
await t("guest sees sign-in prompts on account-only pages", async () => {
  await b.go(B + "/resources"); ok(await b.ev(`document.body.innerText.includes("Sign in to use My resources")`), "resources");
  await b.go(B + "/account"); ok(await b.ev(`document.body.innerText.includes("not logged in")`), "account");
  await b.go(B + "/admin"); ok(await b.ev(`document.body.innerText.includes("Admins only")`), "admin");
});
await t("Explore loads shared courses from the database", async () => {
  await b.go(B + "/explore", 1500);
  ok(await b.waitFor(`!document.querySelector(".loading")`, 15000), "still loading");
  const n = await b.ev(`document.querySelectorAll(".topic-grid li").length`);
  const err = await b.ev(`!!document.querySelector(".alert-error")`);
  ok(!err, "error shown");
  if (n) {
    await b.ev(`document.querySelector(".search-field input").focus()`);
    await b.send("Input.insertText", { text: "zzzz-no-match" });
    ok(await b.waitFor(`document.body.innerText.includes("No matches")`, 3000), "search filter");
  }
  return `${n} shared courses`;
});
await t("missing course shows a friendly message", async () => {
  await b.go(B + "/topics?s=does-not-exist");
  ok(await b.waitFor(`document.body.innerText.includes("couldn't find that course")`, 8000), "no message");
});
await t("404 page", async () => {
  await b.go(B + "/no-such-page");
  for (let i = b.errors.length - 1; i >= 0; i--) if (b.errors[i].includes("status of 404")) b.errors.splice(i, 1); // expected here
  ok(await b.ev(`document.body.innerText.toLowerCase().includes("not found") || document.body.innerText.includes("404")`), "no 404 text");
});

// ---------- upload a syllabus ----------
const pdfPath = join(tmpdir(), "luma-bio101-syllabus.pdf");
writeFileSync(pdfPath, makePdf([
  "BIO 101: Introduction to Biology - Course Syllabus", "",
  "Week 1: The Scientific Method - observation, hypotheses, experiments.",
  "Week 2: Chemistry of Life - water, carbon, macromolecules.",
  "Week 3: Cell Structure - prokaryotic and eukaryotic cells, organelles.",
  "Week 4: Photosynthesis - light reactions and the Calvin cycle.",
  "Week 5: Cellular Respiration - glycolysis, Krebs cycle, ATP.",
  "Week 6: Mendelian Genetics - inheritance and Punnett squares.",
  "Grading: 40% exams, 30% labs, 30% homework. Office hours: Tue 2-4pm.",
]));
let courseUrl = "";
await t("upload rejects a non-PDF on the client", async () => {
  await b.go(B + "/upload");
  const { root } = await b.send("DOM.getDocument");
  const { nodeId } = await b.send("DOM.querySelector", { nodeId: root.nodeId, selector: "input[type=file]" });
  const txt = join(tmpdir(), "luma-notes.txt"); writeFileSync(txt, "hello");
  await b.send("DOM.setFileInputFiles", { nodeId, files: [txt] });
  ok(await b.waitFor(`document.body.innerText.includes("isn't a PDF")`, 3000), "no error");
});
await t("upload a syllabus PDF → topics (real AI)", async () => {
  const { root } = await b.send("DOM.getDocument");
  const { nodeId } = await b.send("DOM.querySelector", { nodeId: root.nodeId, selector: "input[type=file]" });
  await b.send("DOM.setFileInputFiles", { nodeId, files: [pdfPath] });
  ok(await b.waitFor(`document.body.innerText.includes("ready to upload")`, 3000), "file not accepted");
  const started = Date.now();
  await b.clickText("button", "Find my topics");
  ok(await b.waitFor(`location.pathname === "/topics" && document.querySelectorAll(".topic-card").length > 0`, 90000),
    "no topics: " + (await b.ev(`(document.querySelector(".alert-error")||{}).textContent || location.href`)));
  courseUrl = await b.ev("location.href");
  const titles = await b.ev(`[...document.querySelectorAll(".topic-card h3")].map(h => h.textContent).join(" | ")`);
  ok(!/grading|office hours/i.test(titles), "admin items were not skipped");
  return `${((Date.now() - started) / 1000).toFixed(1)}s · ${await b.ev("document.querySelector('h1').textContent")} · ${titles}`;
});
await t("topics page: guest badge and quota note", async () => {
  ok(await b.ev(`document.body.innerText.includes("Saved in this browser")`), "local badge");
  ok(await b.ev(`document.body.innerText.includes("Guests get 5 new lessons a day")`), "quota note");
});
await t("quick mind map: open a branch, search, expand/collapse", async () => {
  await b.clickText(".view-toggle button", "Mind map");
  ok(await b.waitFor(`!!document.querySelector("svg.mindmap .mm-node")`, 3000), "no map");
  const before = await b.ev(`document.querySelectorAll(".mm-node").length`);
  await b.ev(`document.querySelectorAll(".mm-node.d1")[0].dispatchEvent(new MouseEvent("click", { bubbles: true }))`);
  ok(await b.waitFor(`!!document.querySelector(".mm-detail h3")`, 2000), "detail panel");
  ok(await b.ev(`!!document.querySelector(".mm-detail .btn-primary")`), "Open lesson button");
  await b.clickText(".mm-buttons button", "Expand all");
  const expanded = await b.ev(`document.querySelectorAll(".mm-node").length`);
  await b.clickText(".mm-buttons button", "Collapse");
  ok(expanded >= before, "expand all");
  await b.clickText(".mm-actions button", "Download PDF");
  ok(await b.waitFor(`window.__printed >= 1 && !!document.querySelector("#print-root .mindmap")`, 3000), "print");
  return `${before} → ${expanded} nodes when expanded`;
});
await t("detailed mind map (real AI) is drawn and saved", async () => {
  await b.clickText(".mm-actions button", "Make a detailed mind map");
  ok(await b.waitFor(`document.querySelector(".mm-actions button")?.textContent.includes("New detailed map") || !!document.querySelector(".view-toggle ~ .alert-error, .alert-error")`, 150000), "timeout");
  ok(!(await b.ev(`!!document.querySelector(".alert-error")`)), await b.ev(`(document.querySelector(".alert-error")||{}).textContent`));
  const nodes = await b.ev(`document.querySelectorAll(".mm-node").length`);
  await b.clickText(".mm-buttons button", "Expand all");
  const all = await b.ev(`document.querySelectorAll(".mm-node").length`);
  const links = await b.ev(`document.querySelectorAll(".mm-link").length`);
  await b.clickText(".mm-buttons button", "Collapse");
  return `${nodes} nodes visible, ${all} expanded, ${links} cross-links`;
});

// ---------- the lesson ----------
await t("first lesson is generated (real AI) and plays", async () => {
  await b.clickText(".view-toggle button", "Topics");
  await b.ev(`document.querySelector(".topic-card").click()`);
  const started = Date.now();
  ok(await b.waitFor(`!!document.querySelector(".player .wb-board") || !!document.querySelector(".alert-error")`, 120000), "timeout");
  ok(!(await b.ev(`!!document.querySelector(".alert-error")`)), await b.ev(`(document.querySelector(".alert-error")||{}).textContent`));
  const slides = await b.ev(`document.querySelectorAll(".player-progress button").length`);
  const note = await b.ev(`(document.querySelector(".banner")||{}).textContent || ""`);
  return `${((Date.now() - started) / 1000).toFixed(1)}s · ${slides} slides${note ? ` · "${note.slice(0, 70)}"` : ""}`;
});
await t("narration plays sentence by sentence with captions, then moves to slide 2", async () => {
  await b.click(".play-btn");
  ok(await b.waitFor(`!document.querySelector(".caption-bar").classList.contains("idle")`, 4000), "no caption");
  ok(await b.waitFor(`document.querySelector(".slide-counter").textContent.trim().startsWith("2")`, 25000), "did not advance");
  ok(await b.ev(`window.__spoken.length >= 2`), "nothing spoken");
  await b.click(".play-btn"); // pause
  ok(await b.waitFor(`document.querySelector(".play-btn").getAttribute("aria-label") === "Play"`, 2000), "pause");
  return `${await b.ev("window.__spoken.length")} sentences spoken`;
});
await t("controls: next/previous, speed, voice menu, transcript", async () => {
  await b.click('button[aria-label="Next slide"]');
  ok(await b.waitFor(`document.querySelector(".slide-counter").textContent.trim().startsWith("3")`, 2000), "next");
  await b.click('button[aria-label="Previous slide"]');
  ok(await b.waitFor(`document.querySelector(".slide-counter").textContent.trim().startsWith("2")`, 2000), "previous");
  await b.clickText(".speed-group button", "1.5×");
  ok(await b.ev(`localStorage.getItem("rate") === "1.5"`), "speed not saved");
  await b.clickText(".speed-group button", "1×");
  await b.ev(`document.querySelector(".voice-menu").open = true`);
  ok(await b.ev(`[...document.querySelectorAll("#voice-select option")].some(o => o.textContent.includes("Test Voice"))`), "voice list");
  await b.ev(`document.querySelector(".voice-menu").open = false`);
  ok(await b.ev(`document.querySelector(".transcript p").textContent.length > 20`), "transcript");
});
await t("keyboard: → moves on, Space plays and pauses", async () => {
  await b.ev(`document.activeElement.blur()`);
  await b.send("Input.dispatchKeyEvent", { type: "keyDown", key: "ArrowRight", code: "ArrowRight", windowsVirtualKeyCode: 39 });
  ok(await b.waitFor(`document.querySelector(".slide-counter").textContent.trim().startsWith("3")`, 2000), "arrow");
  await b.send("Input.dispatchKeyEvent", { type: "keyDown", key: " ", code: "Space", windowsVirtualKeyCode: 32 });
  ok(await b.waitFor(`document.querySelector(".play-btn").getAttribute("aria-label") === "Pause"`, 2000), "space play");
  await b.send("Input.dispatchKeyEvent", { type: "keyDown", key: " ", code: "Space", windowsVirtualKeyCode: 32 });
  ok(await b.waitFor(`document.querySelector(".play-btn").getAttribute("aria-label") === "Play"`, 2000), "space pause");
});
await t("a lesson opened directly by its URL plays (regression test)", async () => {
  await b.go(await b.ev("location.href"), 3000);
  ok(await b.waitFor(`!!document.querySelector(".play-btn")`, 8000), "no player");
  await sleep(1500);
  ok(await b.ev(`document.querySelectorAll(".player").length`) === 1, "duplicate players: " + await b.ev(`document.querySelectorAll(".player").length`));
  await b.click(".play-btn");
  ok(await b.waitFor(`!document.querySelector(".caption-bar").classList.contains("idle")`, 4000), "Play did nothing");
  await b.click(".play-btn");
  ok(await b.waitFor(`document.querySelector(".play-btn").getAttribute("aria-label") === "Play"`, 2000), "pause");
});
await t("lesson PDF download prints every slide", async () => {
  const before = await b.ev("window.__printed || 0");
  await b.clickText(".study-head button", "Lesson as PDF");
  ok(await b.waitFor(`(window.__printed || 0) > ${before} && document.querySelectorAll("#print-root .lesson-print-page").length > 2`, 3000), "print");
});

// ---------- study tools ----------
await t("study tools are created (real AI)", async () => {
  await b.clickText(".study-empty button", "Create study tools");
  ok(await b.waitFor(`!!document.querySelector(".study-tabs") || !!document.querySelector(".study .alert-error")`, 120000), "timeout");
  ok(!(await b.ev(`!!document.querySelector(".study .alert-error")`)), await b.ev(`(document.querySelector(".study .alert-error")||{}).textContent`));
  return `${await b.ev(`document.querySelector(".quiz-top .muted").textContent`)}`;
});
await t("quiz: answer, feedback, next, final score", async () => {
  const total = await b.ev(`Number(document.querySelector(".quiz-top .muted").textContent.match(/of (\\d+)/)[1])`);
  for (let i = 0; i < total; i++) {
    await b.ev(`document.querySelector(".quiz-option").click()`);
    ok(await b.waitFor(`!!document.querySelector(".quiz-feedback")`, 2000), "no feedback");
    ok(await b.ev(`document.querySelectorAll(".quiz-option.right").length === 1`), "exactly one right answer shown");
    await b.ev(`document.querySelector(".quiz-actions .btn-primary").click()`);
  }
  ok(await b.waitFor(`!!document.querySelector(".quiz-result")`, 2000), "no result");
  return await b.ev(`document.querySelector(".quiz-score").textContent`);
});
await t("flashcards: Space flips the card WITHOUT starting the narration", async () => {
  await b.clickText(".study-tabs button", "Flashcards");
  ok(await b.waitFor(`!!document.querySelector(".flashcard")`, 5000), "no cards");
  await b.ev(`document.activeElement.blur()`);
  await b.send("Input.dispatchKeyEvent", { type: "keyDown", key: " ", code: "Space", windowsVirtualKeyCode: 32 });
  ok(await b.waitFor(`document.querySelector(".flashcard").classList.contains("flipped")`, 2000), "did not flip");
  ok(await b.ev(`document.querySelector(".play-btn").getAttribute("aria-label") === "Play"`), "narration started too (bug)");
  const left = await b.ev(`document.querySelector(".cards-left").textContent`);
  await b.send("Input.dispatchKeyEvent", { type: "keyDown", key: "2", code: "Digit2", windowsVirtualKeyCode: 50 });
  ok(await b.waitFor(`document.querySelector(".cards-left").textContent !== ${JSON.stringify(left)}`, 2000), "2 = got it");
  ok(await b.ev(`document.querySelector(".cards-box.box-2 span").textContent === "1"`), "box counts");
  return `${left} → ${await b.ev(`document.querySelector(".cards-left").textContent`)}`;
});
await t("summary and all three note types render and print", async () => {
  await b.clickText(".study-tabs button", "Summary");
  ok(await b.waitFor(`!!document.querySelector(".sheet-summary .sheet-overview")`, 2000), "summary");
  for (const label of ["A4 cheat sheet", "Open-note exam", "Short notes"]) {
    await b.clickText(".study-tabs button", "Notes");
    await b.clickText(".sheet-toolbar .speed-group button", label);
    ok(await b.waitFor(`!!document.querySelector(".study-panel .sheet")`, 2000), label);
  }
  const before = await b.ev("window.__printed || 0");
  await b.clickText(".sheet-toolbar button", "Download PDF");
  ok(await b.waitFor(`(window.__printed || 0) > ${before} && !!document.querySelector("#print-root .sheet")`, 3000), "print");
});
await t("everything is saved: reload plays instantly, study tools and progress kept", async () => {
  const url = await b.ev("location.href");
  await b.go(url, 3000);
  ok(await b.waitFor(`!!document.querySelector(".player .wb-board")`, 5000), "lesson not saved");
  ok(!(await b.ev(`!!document.querySelector(".generating")`)), "generated again");
  ok(await b.ev(`document.querySelector(".slide-counter").textContent.trim().startsWith("3")`), "progress (slide 3) not kept: " + await b.ev(`document.querySelector(".slide-counter").textContent`));
  ok(await b.ev(`!!document.querySelector(".study-tabs")`), "study tools not saved");
  await b.clickText(".study-tabs button", "Flashcards");
  ok(await b.waitFor(`document.querySelector(".cards-box.box-2 span")?.textContent === "1"`, 3000), "flashcard progress not kept");
});
await t("next topic was prepared in the same request (free bonus lesson)", async () => {
  await b.clickText(".topic-nav a", "Next topic");
  const fast = await b.waitFor(`!!document.querySelector(".player .wb-board")`, 4000);
  ok(fast, "next lesson wasn't ready instantly");
});

// ---------- library ----------
await t("My library lists the course, and deleting it works", async () => {
  await b.go(B + "/history");
  ok(await b.waitFor(`document.querySelectorAll(".library-row").length >= 1`, 5000), "not listed");
  const row = await b.ev(`document.querySelector(".library-row .library-text span").textContent`);
  await b.ev(`window.confirm = () => true`);
  const n = await b.ev(`document.querySelectorAll(".library-row").length`);
  await b.ev(`document.querySelector(".library-row .btn-danger").click()`);
  ok(await b.waitFor(`document.querySelectorAll(".library-row").length === ${n - 1}`, 3000), "delete");
  return row;
});

// ---------- phone-sized screen ----------
await b.send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
for (const path of ["/", "/upload", "/explore", "/login", "/history", "/resources"]) {
  await t(`phone layout ${path}: no sideways scrolling`, async () => {
    await b.go(B + path, 2200);
    ok(await noOverflow(), `page is ${await b.ev("document.documentElement.scrollWidth")}px wide`);
  });
}
await t("phone menu opens", async () => {
  await b.go(B + "/", 2000);
  await b.ev(`document.querySelector(".menu summary").click()`);
  ok(await b.waitFor(`document.querySelector(".menu").open && document.querySelectorAll(".menu-panel a").length > 3`, 2000), "menu");
});

await b.close();
console.log(`\n${pass}/${pass + fail} browser checks passed`);
