// A one-off check that .env.local has a working key and model name.
// Run it with Node. It is not part of the website.

const { askGemini } = require("../lib/gemini");

async function main() {
  // A tiny, cheap prompt. We only care that some reply comes back.
  const reply = await askGemini(
    "Reply with exactly this word and nothing else: pong"
  );
  console.log("Gemini replied:", reply);
  console.log("Stage 1 test passed. The key and model name work.");
}

main().catch((error) => {
  console.error(error.message || error);
  process.exitCode = 1;
});
