// lib/extract.js — pulls plain text out of uploaded study materials, on the server.
// Supported: PDF, Word (.docx), PowerPoint (.pptx), plain text / Markdown.
// Files are untrusted, so: we detect the real type from the file's first bytes (not its name),
// refuse oversized or "zip bomb" archives, and cap how much text we keep.
import "server-only";
import { unzipSync, strFromU8 } from "fflate";
import { extractText as extractPdfText, getDocumentProxy } from "unpdf";

const MAX_TEXT_PER_FILE = 200_000; // characters
const MAX_UNZIPPED_ENTRY = 30 * 1024 * 1024; // 30 MB per file inside a .docx/.pptx
const MAX_UNZIPPED_TOTAL = 80 * 1024 * 1024; // 80 MB for everything we unpack from one file

export class ExtractError extends Error {}

const startsWith = (bytes, sig) => sig.every((b, i) => bytes[i] === b);
const isPdf = (b) => startsWith(b, [0x25, 0x50, 0x44, 0x46]); // %PDF
const isZip = (b) => startsWith(b, [0x50, 0x4b, 0x03, 0x04]); // PK.. (docx/pptx are zip files)

/** Turns XML entity codes (&amp; &#8217; …) back into characters. */
function decodeXml(s) {
  return s
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => safeChar(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => safeChar(Number.parseInt(n, 16)))
    .replace(/&amp;/g, "&");
}
function safeChar(code) {
  try {
    return code > 0 && code < 0x110000 ? String.fromCodePoint(code) : "";
  } catch {
    return "";
  }
}

/** Opens a .docx/.pptx safely: only the parts we need, refusing huge uncompressed sizes. */
function unzipParts(bytes, wanted) {
  let total = 0;
  try {
    return unzipSync(bytes, {
      filter(file) {
        if (!wanted(file.name)) return false;
        if (file.originalSize > MAX_UNZIPPED_ENTRY) throw new ExtractError("too big inside");
        total += file.originalSize;
        if (total > MAX_UNZIPPED_TOTAL) throw new ExtractError("too big inside");
        return true;
      },
    });
  } catch (e) {
    if (e instanceof ExtractError) throw new ExtractError("That file is too large inside to read.");
    throw new ExtractError("That file looks damaged.");
  }
}

function docxText(bytes) {
  const parts = unzipParts(bytes, (n) => n === "word/document.xml");
  const xml = parts["word/document.xml"];
  if (!xml) throw new ExtractError("That doesn't look like a Word (.docx) document.");
  return decodeXml(
    strFromU8(xml)
      .replace(/<\/w:p>/g, "\n") // paragraph ends → new lines
      .replace(/<w:tab\/>/g, " ")
      .replace(/<[^>]+>/g, "")
  );
}

function pptxText(bytes) {
  const parts = unzipParts(bytes, (n) => /^ppt\/(slides|notesSlides)\/(slide|notesSlide)\d+\.xml$/.test(n));
  const num = (n) => Number(n.match(/(\d+)\.xml$/)[1]);
  const slides = Object.keys(parts).filter((n) => n.startsWith("ppt/slides/")).sort((a, b) => num(a) - num(b));
  if (slides.length === 0) throw new ExtractError("That doesn't look like a PowerPoint (.pptx) file.");
  const textOf = (name) =>
    decodeXml(
      (strFromU8(parts[name]).match(/<a:t>([\s\S]*?)<\/a:t>/g) || []).map((t) => t.slice(5, -6)).join(" ")
    );
  return slides
    .map((name) => {
      const notes = `ppt/notesSlides/notesSlide${num(name)}.xml`;
      const speaker = parts[notes] ? textOf(notes) : "";
      return `Slide ${num(name)}: ${textOf(name)}${speaker ? `\nSpeaker notes: ${speaker}` : ""}`;
    })
    .join("\n\n");
}

async function pdfText(bytes) {
  try {
    const pdf = await getDocumentProxy(bytes);
    const { text } = await extractPdfText(pdf, { mergePages: true });
    return text || "";
  } catch {
    throw new ExtractError("We couldn't read that PDF. It may be damaged or password-protected.");
  }
}

/**
 * Returns { kind, text } for one file. `name` is only used to tell .docx from .pptx and to
 * accept text files; the real type is checked from the bytes.
 */
export async function extractFileText(bytes, name) {
  const lower = String(name || "").toLowerCase();
  let kind;
  let text;
  if (isPdf(bytes)) {
    kind = "pdf";
    text = await pdfText(bytes);
  } else if (isZip(bytes) && lower.endsWith(".docx")) {
    kind = "docx";
    text = docxText(bytes);
  } else if (isZip(bytes) && lower.endsWith(".pptx")) {
    kind = "pptx";
    text = pptxText(bytes);
  } else if (/\.(txt|md|markdown)$/.test(lower)) {
    kind = "text";
    text = new TextDecoder("utf-8", { fatal: false }).decode(bytes);
    if (text.includes("\u0000")) throw new ExtractError("That text file contains binary data.");
  } else {
    throw new ExtractError("Unsupported file. Please use PDF, Word (.docx), PowerPoint (.pptx), or text files.");
  }
  // Tidy: no control characters, collapse long whitespace runs, cap the length.
  text = text
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, MAX_TEXT_PER_FILE);
  return { kind, text };
}
