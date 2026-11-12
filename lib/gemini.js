// This file is the ONLY place in the app that talks to Google Gemini.
// It lives in lib/ because it is shared server code, not a page and not an API route.
// Route files will import it later. Browser code must never import it, because
// that would risk sending the secret API key to the user's browser.

const { GoogleGenAI } = require("@google/genai");

function readRequiredEnv(name) {
  const value = process.env[name];
  // An empty string is just as broken as a missing variable, so treat both as missing.
  if (!value || !value.trim()) {
    throw new Error(
      name +
        " is missing. Open .env.local, set " +
        name +
        ", save the file, and run the test again."
    );
  }
  return value.trim();
}

function createClient() {
  // The key is read here, on the server, from the environment. It is never returned.
  const apiKey = readRequiredEnv("GEMINI_API_KEY");
  return new GoogleGenAI({ apiKey });
}

function scrubSecrets(message) {
  const key = process.env.GEMINI_API_KEY || "";
  if (!key) return message;
  // If Google echoes the key back inside an error, strip it before anyone logs the error.
  return String(message).split(key).join("[redacted]");
}

/**
 * Send one prompt to Gemini and return the reply as plain text.
 *
 * options.systemInstruction: rules for the model (for example "reply with JSON only").
 * options.json: when true, ask Gemini to reply with JSON instead of a paragraph.
 * options.temperature: 0 is almost the same every time; higher is more varied. Default 0.4.
 */
async function askGemini(prompt, options = {}) {
  if (typeof prompt !== "string" || !prompt.trim()) {
    throw new Error("askGemini was called without a prompt.");
  }

  const model = readRequiredEnv("GEMINI_MODEL");
  const client = createClient();
  const temperature =
    typeof options.temperature === "number" ? options.temperature : 0.4;

  const config = { temperature };
  if (options.systemInstruction) {
    // A system instruction is a separate "house rules" message, not mixed into the syllabus text.
    config.systemInstruction = options.systemInstruction;
  }
  if (options.json) {
    // This asks the model to emit JSON text. We still check the shape ourselves later.
    config.responseMimeType = "application/json";
  }

  let response;
  try {
    response = await client.models.generateContent({
      model,
      contents: prompt,
      config,
    });
  } catch (error) {
    const detail = scrubSecrets(error && error.message ? error.message : error);
    // Log the useful detail on the server. Callers that talk to the browser should
    // catch this and show the user a generic sentence instead of this message.
    console.error("Gemini request failed:", detail);
    throw new Error("The AI request failed. Check the server log for details.");
  }

  const text = response && typeof response.text === "string" ? response.text.trim() : "";
  if (!text) {
    console.error("Gemini returned an empty reply for model", model);
    throw new Error("The AI returned an empty reply.");
  }
  return text;
}

module.exports = { askGemini };
