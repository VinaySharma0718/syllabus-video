// A one-off check that .env.local has a working key and model name. Not part of the website.
// Run from the project folder:
//   node --env-file=.env.local --conditions=react-server scripts/test-gemini.mjs
// --env-file loads .env.local (Next.js does this for you; plain Node does not).
// --conditions=react-server tells the "server-only" guard that this is server code.
import { askGemini } from "../lib/gemini.js";

try {
  // A tiny, cheap prompt. We only care that some reply comes back.
  const reply = await askGemini("Reply with exactly this word and nothing else: pong");
  console.log("Gemini replied:", reply);
  console.log("Stage 1 test passed. The key and model name work.");
} catch (error) {
  console.error("Test failed:", error.message, error.status ? `(HTTP ${error.status})` : "");
  process.exitCode = 1;
}
