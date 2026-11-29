// tests/extract.test.mjs — reading uploaded files safely (PDF, Word, PowerPoint, text).
// The Word/PowerPoint files are built in memory: a .docx/.pptx is just a zip of XML files.
import { test } from "node:test";
import assert from "node:assert/strict";
import { zipSync, strToU8 } from "fflate";
import { extractFileText, ExtractError } from "../lib/extract.js";
import { makePdf } from "./helpers.mjs";

test("reads text from a PDF", async () => {
  const { kind, text } = await extractFileText(makePdf(["Week 1: Cell structure", "Week 2: Photosynthesis"]), "syllabus.pdf");
  assert.equal(kind, "pdf");
  assert.match(text, /Cell structure/);
  assert.match(text, /Photosynthesis/);
});

test("reads a Word document (.docx), decoding XML entities", async () => {
  const docx = zipSync({
    "word/document.xml": strToU8('<w:document><w:body><w:p><w:r><w:t>Cells &amp; tissues</w:t></w:r></w:p><w:p><w:r><w:t>Caf&#233;</w:t></w:r></w:p></w:body></w:document>'),
  });
  const { kind, text } = await extractFileText(docx, "notes.docx");
  assert.equal(kind, "docx");
  assert.equal(text, "Cells & tissues\nCafé");
});

test("reads PowerPoint slides in order, with speaker notes", async () => {
  const pptx = zipSync({
    "ppt/slides/slide2.xml": strToU8("<p:sld><a:t>Second slide</a:t></p:sld>"),
    "ppt/slides/slide1.xml": strToU8("<p:sld><a:t>First</a:t><a:t>slide</a:t></p:sld>"),
    "ppt/notesSlides/notesSlide1.xml": strToU8("<p:notes><a:t>Say hello</a:t></p:notes>"),
  });
  const { kind, text } = await extractFileText(pptx, "deck.pptx");
  assert.equal(kind, "pptx");
  assert.equal(text, "Slide 1: First slide\nSpeaker notes: Say hello\n\nSlide 2: Second slide");
});

test("reads plain text and refuses binary disguised as text", async () => {
  assert.equal((await extractFileText(strToU8("Hello\n\n\n\nworld"), "a.md")).text, "Hello\n\nworld");
  await assert.rejects(extractFileText(new Uint8Array([72, 0, 105]), "a.txt"), ExtractError);
});

test("refuses unsupported or mislabelled files", async () => {
  await assert.rejects(extractFileText(strToU8("MZ fake exe"), "virus.exe"), /Unsupported/);
  // A zip renamed to .docx without Word's main file inside:
  await assert.rejects(extractFileText(zipSync({ "x.txt": strToU8("hi") }), "fake.docx"), /doesn't look like a Word/);
  // Not a real PDF (wrong first bytes), even though it's called .pdf:
  await assert.rejects(extractFileText(strToU8("hello"), "fake.pdf"), /Unsupported/);
});

test("refuses 'zip bombs' (tiny files that unpack into huge ones)", async () => {
  // 40 MB of zeros compresses to a few KB; unpacking it must be refused, not attempted.
  const bomb = zipSync({ "word/document.xml": new Uint8Array(40 * 1024 * 1024) }, { level: 9 });
  assert.ok(bomb.length < 200_000);
  await assert.rejects(extractFileText(bomb, "bomb.docx"), /too large inside/);
});
