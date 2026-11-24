// lib/gemini.js — the ONLY file in the app that talks to Google Gemini.
// It lives in lib/ because it is shared server code: not a page, not an API route.
// Our two API routes import it. Browser code must never import it.

// This line makes the BUILD FAIL if any browser ("client") component ever imports
// this file. It is a safety net: the secret key can't leak into browser code by accident.
import "server-only";
import { GoogleGenAI } from "@google/genai";

function readRequiredEnv(name) {
  const value = process.env[name];
  // An empty string is just as broken as a missing variable, so treat both as missing.
  if (!value || !value.trim()) {
    throw new Error(`${name} is missing. Set it in .env.local (or in Vercel's Environment Variables).`);
  }
  // Forgive a common copy-paste mistake: surrounding quotes, e.g. "gemini-3.5-flash".
  return value.trim().replace(/^["']|["']$/g, "").trim();
}

function readModelName() {
  const model = readRequiredEnv("GEMINI_MODEL");
  // Model names look like "gemini-3.5-flash": lowercase letters, digits, dots and dashes.
  // We don't print the value (in case a key was pasted into the wrong box by mistake).
  if (!/^(models\/)?[a-z0-9][a-z0-9.-]*$/.test(model)) {
    throw new Error(
      `GEMINI_MODEL is not a valid model name (it has ${model.length} characters, spaces or other symbols). ` +
        "Set it to exactly: gemini-3.5-flash"
    );
  }
  return model;
}

// Create the client once and reuse it, instead of building a new one per request.
let client = null;
function getClient() {
  if (!client) {
    // The key is read here, on the server, from the environment. It is never returned or logged.
    client = new GoogleGenAI({ apiKey: readRequiredEnv("GEMINI_API_KEY") });
  }
  return client;
}

function scrubSecrets(message) {
  const key = process.env.GEMINI_API_KEY || "";
  // If Google ever echoes the key back inside an error, strip it before we log the error.
  return key ? String(message).split(key).join("[redacted]") : String(message);
}

/**
 * Send one prompt to Gemini and return the reply as plain text.
 *
 * options.systemInstruction  "house rules" for the model, kept separate from the user's data.
 * options.jsonSchema         if given, Gemini must reply with JSON matching this shape.
 * options.temperature        0 = predictable, higher = more varied. Default 0.4.
 * options.maxOutputTokens    upper limit on reply length (protects our free quota).
 */
export async function askGemini(prompt, options = {}) {
  if (typeof prompt !== "string" || !prompt.trim()) {
    throw new Error("askGemini was called without a prompt.");
  }

  const config = {
    temperature: typeof options.temperature === "number" ? options.temperature : 0.4,
  };
  if (options.maxOutputTokens) config.maxOutputTokens = options.maxOutputTokens;
  if (options.systemInstruction) config.systemInstruction = options.systemInstruction;
  if (options.jsonSchema) {
    // "Structured output": Google constrains the reply to this JSON shape.
    // We STILL validate it ourselves afterwards (lib/validate.js) — never trust, always check.
    config.responseMimeType = "application/json";
    config.responseJsonSchema = options.jsonSchema;
  }

  let model;
  let response;
  try {
    // Inside the try so a missing setting is LOGGED (shows in Vercel's Logs tab), not silent.
    model = readModelName();
    response = await getClient().models.generateContent({ model, contents: prompt, config });
  } catch (error) {
    // Full detail goes to the SERVER log only (your terminal, or Vercel's Logs tab).
    console.error("Gemini request failed:", scrubSecrets(error?.message ?? error));
    // A tagged error so routes can tell "Google is busy/over quota" apart from other failures.
    const err = new Error("AI request failed");
    err.status = typeof error?.status === "number" ? error.status : undefined;
    throw err;
  }

  const text = typeof response?.text === "string" ? response.text.trim() : "";
  if (!text) {
    console.error("Gemini returned an empty reply for model", model);
    throw new Error("AI returned an empty reply");
  }
  return text;
}
