// tests/live/cdp.mjs — a tiny driver for headless Chrome using the Chrome DevTools Protocol
// (the same protocol DevTools itself uses). No test framework needed: we launch Chrome, open a
// WebSocket to it, and send commands like "navigate", "evaluate this JavaScript", "click".
// Set CHROME_PATH if Chrome isn't in the default place for your system.
import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const CHROME =
  process.env.CHROME_PATH ||
  (process.platform === "win32"
    ? "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe"
    : process.platform === "darwin"
      ? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
      : "google-chrome");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export { sleep };

export async function launch({ width = 1280, height = 900, port = 9333, profile = "cc-luma-test", mobile = false } = {}) {
  const dir = join(tmpdir(), profile); // a throwaway browser profile
  mkdirSync(dir, { recursive: true });
  const proc = spawn(CHROME, [
    "--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${dir}`,
    `--window-size=${width},${height}`, "--no-first-run", "--no-default-browser-check",
    "--disable-extensions", "--hide-scrollbars", "--mute-audio", "about:blank",
  ], { stdio: "ignore" });
  let targets;
  for (let i = 0; i < 60; i++) {
    try { targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json(); if (targets.find((t) => t.type === "page")) break; } catch {}
    await sleep(250);
  }
  const page = targets.find((t) => t.type === "page");
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener("open", r, { once: true }));
  let id = 0;
  const pending = new Map();
  const handlers = [];
  ws.addEventListener("message", (m) => {
    const msg = JSON.parse(m.data);
    if (msg.id && pending.has(msg.id)) { const { res, rej } = pending.get(msg.id); pending.delete(msg.id); msg.error ? rej(new Error(msg.error.message)) : res(msg.result); }
    else if (msg.method) handlers.forEach((h) => h(msg));
  });
  const send = (method, params = {}) => new Promise((res, rej) => { const i = ++id; pending.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params })); });
  const errors = [];
  handlers.push((m) => {
    if (m.method === "Runtime.exceptionThrown") errors.push("exception: " + (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text).split("\n")[0]);
    if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") errors.push("console.error: " + m.params.args.map((a) => a.value ?? a.description ?? "").join(" ").slice(0, 1500));
    if (m.method === "Log.entryAdded" && m.params.entry.level === "error") errors.push("log: " + m.params.entry.text.slice(0, 200) + " " + (m.params.entry.url || ""));
  });
  await send("Page.enable"); await send("Runtime.enable"); await send("Log.enable"); await send("Network.enable");
  await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile });
  const ev = async (expr) => {
    const r = await send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error("eval failed: " + (r.exceptionDetails.exception?.description || r.exceptionDetails.text));
    return r.result.value;
  };
  const go = async (url, wait = 2500) => { await send("Page.navigate", { url }); await sleep(wait); };
  const waitFor = async (expr, ms = 15000) => { const end = Date.now() + ms; while (Date.now() < end) { try { if (await ev(expr)) return true; } catch {} await sleep(200); } return false; };
  const click = (sel) => ev(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); if (!el) return false; el.click(); return true; })()`);
  const clickText = (sel, text) => ev(`(() => { const el = [...document.querySelectorAll(${JSON.stringify(sel)})].find(e => e.textContent.includes(${JSON.stringify(text)})); if (!el) return false; el.click(); return true; })()`);
  const shot = async () => (await send("Page.captureScreenshot", { format: "png" })).data;
  const close = async () => { try { await send("Browser.close"); } catch {} proc.kill(); };
  return { send, ev, go, waitFor, click, clickText, shot, close, errors, handlers };
}

// A fake speech engine, so narration can be tested headlessly: each "sentence" lasts ~150 ms.
export const FAKE_SPEECH = `(() => {
  const voices = [{ name: "Test Voice (Natural)", lang: "en-US", voiceURI: "test-voice", localService: true, default: true }];
  let queue = [], current = null, paused = false;
  function next() {
    if (current || paused || !queue.length) return;
    const u = (current = queue.shift());
    setTimeout(() => {
      if (current !== u) return; // cancelled meanwhile
      u.onstart && u.onstart({});
      setTimeout(() => { if (current !== u) return; current = null; u.onend && u.onend({}); next(); }, 150);
    }, 10);
  }
  window.__spoken = [];
  const synth = {
    getVoices: () => voices, speak(u) { window.__spoken.push(u.text); queue.push(u); next(); },
    cancel() { const all = [current, ...queue].filter(Boolean); queue = []; current = null; all.forEach(u => u.onerror && u.onerror({ error: "canceled" })); },
    pause() { paused = true; }, resume() { paused = false; next(); },
    addEventListener() {}, removeEventListener() {}, speaking: false, pending: false, paused: false,
  };
  Object.defineProperty(window, "speechSynthesis", { value: synth, configurable: true });
  window.SpeechSynthesisUtterance = function (text) { this.text = text; };
})()`;
