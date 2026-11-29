<div align="center">

<img src="docs/logo.svg" alt="LUMa logo" width="88" />

# LUMa

**Turn your syllabus into something you can see.**

LUMa turns a course syllabus into short, narrated whiteboard lessons.
Upload the PDF, pick a topic, and watch it explained step by step.

[**Live app →**](https://syllabus-video.vercel.app) &nbsp;·&nbsp; [How it works](#how-it-works) &nbsp;·&nbsp; [Getting started](#getting-started) &nbsp;·&nbsp; [Security](#security)

<br />

<img src="docs/screenshots/landing.png" alt="LUMa landing page" width="860" />

</div>

---

## Overview

A syllabus tells students *what* they will study, but rarely helps them picture it. LUMa reads a
course outline, finds the topics inside it, and turns each one into a 5–8 slide lesson that is
**drawn on a whiteboard while a narrator explains it**, the way a good tutor would at a board.

It is built to run entirely on free tiers: lessons are written by Google Gemini, narration uses the
voices already built into the student's browser, and accounts live in Supabase.

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/player.png" alt="Whiteboard lesson player" /></td>
    <td width="50%"><img src="docs/screenshots/topics.png" alt="Course topics" /></td>
  </tr>
  <tr>
    <td align="center"><sub>The whiteboard lesson player</sub></td>
    <td align="center"><sub>Every topic in a course, with saved progress</sub></td>
  </tr>
</table>

## Features

**Learning**
- **Syllabus → topics.** Upload a PDF (up to 4 MB); LUMa extracts the course's topics in order.
- **Whiteboard lessons.** Titles and bullets are hand-written, icons are drawn stroke by stroke with a moving marker, and a key phrase pops in as a caption, all in sync with the narration.
- **Narration and captions.** Browser text-to-speech with the most natural voice picked automatically, a grouped voice picker with preview, pitch, 0.5×–2× speed, and live captions of the sentence being spoken.
- **Learn at your own pace.** Play/pause resumes mid-sentence, speed and voice changes never restart the lesson, slides advance only when both the voice and the drawing have finished, and there is a full transcript.

**Study tools** (one click per lesson)
- **Quiz:** multiple-choice questions with instant feedback, explanations and your best score.
- **Flashcards game:** flip cards and sort them with spaced repetition (Learning → Reviewing → Mastered), with streaks.
- **Summary sheet:** overview, key points and key terms.
- **Notes for exams:** an **A4 cheat sheet**, detailed **open-note exam notes**, and **short notes**.
- **Download as PDF:** every sheet, and the whole lesson (one slide per page, with narration), via the browser's "Save as PDF".

**My resources** (signed-in)
- Upload up to 5 files (PDF, Word `.docx`, PowerPoint `.pptx`, text/Markdown; 20 MB each) straight to private storage.
- LUMa reads them, deletes the uploads, and builds a course: title, topics and a **mind map**.
- Lessons for these courses are written from the most relevant passages of **your** material; quizzes and notes follow.
- Your files' text stays private to you, even if you share the course.

**Video courses** (signed-in)
- Paste a **YouTube link**, or upload a lecture **video/recording** (MP4, WebM, MOV, MP3, M4A, WAV; up to 50 MB).
- Gemini watches it and writes **timestamped study notes**, then LUMa builds topics, a detailed mind map and lessons from them.
- YouTube courses show the original video (privacy-enhanced player); uploaded files are deleted after processing.

**Mind maps**
- Detailed, interactive maps (up to 4 levels, an explanation on every idea, cross-links): expand/collapse, search, zoom and pan, and "Open lesson" from any topic.
- Downloadable as a PDF: the full map plus a readable outline.

**Accounts and sharing**
- **Accounts.** Sign up / log in; courses, lessons and "continue from slide N" progress follow you across devices.
- **Guest mode.** No account needed to try it; guest work is saved on the device and moved into the account automatically on sign-up.
- **Private or public.** Each course is *Just me* or *Everyone*. Public courses appear on **Explore** for any student to watch.
- **Admin dashboard.** The master account sees all users and courses, can change visibility, remove content and manage roles.

**Built to stay free**
- **Lesson reuse.** If a lesson on the same topic already exists, it is reused at no AI cost.
- **Batching.** Opening a topic also prepares the next one in the same AI request.
- **Fair daily allowance.** 3 uploads and 10 new lessons per account per day (guests 2 and 5; admins unlimited).
- **Model fallback.** If one Gemini model is busy or out of quota, the next one in the list is used.

## How it works

```mermaid
flowchart LR
    A[Student uploads<br/>syllabus PDF] --> B["/api/topics<br/>checks PDF, extracts text"]
    B --> C[Gemini<br/>topics as JSON]
    C --> D[Validated topics<br/>saved to library]
    D --> E[Student picks<br/>a topic]
    E --> F{Lesson already<br/>exists?}
    F -- yes --> H
    F -- no --> G["/api/slides<br/>Gemini writes slides,<br/>icons & narration"]
    G --> H[Whiteboard player<br/>draws + speaks in sync]
```

1. **Upload.** The PDF is checked (type, size, real `%PDF` header), read in memory and never stored.
2. **Topics.** Gemini returns the topics as structured JSON; the server validates every field.
3. **Lesson.** For a chosen topic, Gemini writes slides (title, bullets, narration, icon names, caption).
4. **Playback.** The browser draws each slide on the whiteboard and narrates it with the Web Speech API.

## Tech stack

| Layer | Technology |
|---|---|
| Framework | [Next.js 16](https://nextjs.org) (App Router), React 19, plain JavaScript |
| Styling | Hand-written CSS design system (Outfit, Inter and Patrick Hand via `next/font`) |
| AI | [Google Gemini](https://ai.google.dev) via the official `@google/genai` SDK, structured JSON output |
| Documents | [`unpdf`](https://github.com/unjs/unpdf) for PDF, [`fflate`](https://github.com/101arrowz/fflate) to read Word/PowerPoint |
| Accounts & data | [Supabase](https://supabase.com) (Postgres, Auth, Row Level Security) |
| Voice | Web Speech API (`speechSynthesis`), in the browser |
| Icons & art | [Lucide](https://lucide.dev) icons, original hand-drawn SVG illustrations |
| Hosting | [Vercel](https://vercel.com) |

## Getting started

### Prerequisites
- Node.js 20 or newer
- A free [Google AI Studio](https://aistudio.google.com/apikey) API key
- *(Optional, for accounts)* a free [Supabase](https://supabase.com) project

### 1. Install
```bash
git clone https://github.com/VinaySharma0718/syllabus-video.git
cd syllabus-video
npm install
cp .env.example .env.local
```

### 2. Configure `.env.local`

| Variable | Required | Description |
|---|---|---|
| `GEMINI_API_KEY` | ✅ | Gemini API key. **Server-only**, never exposed to the browser. |
| `GEMINI_MODEL` | ✅ | One model, or a comma-separated fallback list, e.g. `gemini-3.5-flash,gemini-3.5-flash-lite` |
| `NEXT_PUBLIC_SUPABASE_URL` | optional | Supabase project URL (enables accounts) |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | optional | Supabase **publishable** key (public by design; data is protected by RLS) |

Without the Supabase variables, LUMa runs in guest-only mode.

### 3. Set up the database *(only if using accounts)*
In Supabase → **SQL Editor**, run [`supabase/schema.sql`](supabase/schema.sql). It is safe to re-run and creates
the tables, security policies, daily allowance and hardening rules. Then, under
**Authentication → Sign In / Providers → User Signups**, decide whether email confirmation is required
(it needs an email provider configured for production use).

> The **first account** that signs up becomes the admin.

### 4. Run
```bash
npm run dev       # development, http://localhost:3000
npm run build     # production build
npm start         # serve the production build
```

### 5. Test
```bash
npm test                    # 25 unit tests: validators, file reading, guards (no AI, no server)
node tests/live/api.mjs     # 46 API and security checks (app running; no AI quota used)
node tests/live/e2e.mjs     # 34 browser checks in headless Chrome (app running; ~4 AI requests)
```
See [docs/LEARNING-NOTES.md](docs/LEARNING-NOTES.md#6-testing) for what each test covers.

## Deployment

1. Push the repository to GitHub and import it in [Vercel](https://vercel.com/new).
2. Add the environment variables above in **Project → Settings → Environment Variables**
   (`GEMINI_API_KEY` as a secret; the two `NEXT_PUBLIC_` values as plain config).
3. Deploy. Every push to `main` redeploys automatically.

## Security

LUMa was built with security as a requirement, not an afterthought:

- **Secrets stay on the server.** The Gemini key is read only by `lib/gemini.js`, which is guarded by `server-only`; it is never sent to the browser and is scrubbed from logs.
- **Untrusted input everywhere.** Uploads are checked by MIME type *and* magic bytes, capped at 4 MB, and processed in memory; JSON bodies are size-capped while being read; every field is validated.
- **Prompt-injection defence.** Syllabus and topic text is fenced and labelled as untrusted data, output is forced into a JSON schema, and every AI reply is re-validated; icons can only be chosen from a fixed allow-list.
- **No XSS surface.** All AI and user text is rendered as plain React text; there is no `dangerouslySetInnerHTML` anywhere.
- **Database-enforced access control.** Supabase Row Level Security and column-level grants decide who can read or change every row: private courses are visible only to their owner and admins, users cannot change their own role, only the first account ever becomes admin, and admin-only data is served through functions that check the caller's role.
- **Abuse limits.** Per-IP rate limits, per-account daily AI allowances checked on the server, and database triggers that cap how much any account can write per day.
- **Hardened responses.** Cross-site requests to the API are rejected; responses include a Content-Security-Policy (`frame-ancestors`, `object-src`, `base-uri`, `form-action`), HSTS, `X-Frame-Options`, `X-Content-Type-Options`, a restrictive `Permissions-Policy` and `Cross-Origin-Opener-Policy`.
- **Dependencies.** `npm audit` reports no known vulnerabilities.

Found a security issue? Please report it privately to the maintainer rather than opening a public issue.

## Project structure

```
app/
  page.js              Landing page
  upload/              Upload a syllabus
  topics/  topic/      A course's topics, and the lesson player
  explore/             Public courses
  history/             My library
  login/ signup/ account/ admin/
  api/topics/route.js  PDF → topics (server)
  api/slides/route.js  Topic(s) → lessons (server)
  api/study/route.js   Lesson → quiz, flashcards, summary, notes (server)
  api/resources/route.js  Your files → course, topics, mind map (server)
  api/video/route.js   YouTube link / video file → notes → course (server)
  api/mindmap/route.js Detailed mind map for any course (server)
components/            Whiteboard, SlidePlayer, study tools, header/footer, landing illustrations
lib/
  gemini.js            The only code that talks to Gemini (server-only)
  validate.js          Schemas and validation for all AI output and input
  extract.js excerpt.js  Read PDF/Word/PowerPoint/text safely; pick relevant passages (server)
  coursePlanner.js youtube.js  Shared course planning; YouTube link validation
  rateLimit.js quota.js requestGuard.js   Abuse protection (server-only)
  supabase.js auth.js library.js history.js   Accounts and data (browser)
supabase/              SQL: schema, security policies, allowance, hardening
tests/                 Unit tests (npm test) and live API/browser tests (tests/live/)
docs/                  Logo, screenshots, and LEARNING-NOTES.md (every file and decision explained)
GUIDE.md               A stage-by-stage build walkthrough written for beginners
```

## Usage limits

The free Gemini tier allows a limited number of requests per model per day, shared by everyone using
the app. LUMa makes this go further by reusing lessons, batching, and falling back across models, and
divides it fairly with per-account daily allowances. Watching saved, shared or reused lessons never
uses AI quota. For larger audiences, enabling Gemini's pay-as-you-go tier removes this limit at a very
low cost per lesson.

## Roadmap

- [x] Quizzes, flashcards (spaced repetition), summary sheets and notes for every lesson
- [x] PDF export: A4 cheat sheet, open-note exam notes, short notes, summaries and full lessons
- [x] **My resources:** build a course from your own PDFs, Word, PowerPoint and text files, with lessons written from your material
- [x] Mind maps for every course (AI-drawn for resource courses), downloadable as PDF
- [x] Lessons and study tools from a **YouTube link**
- [x] Lessons from your own **video or audio files**
- [ ] Scanned-PDF support (OCR)
- [ ] Course-level progress tracking and study streaks

## Creator

**Vinay Sharma**, design and development.
GitHub: [VinaySharma0718](https://github.com/VinaySharma0718)

## Acknowledgements

[Next.js](https://nextjs.org) · [Google Gemini](https://ai.google.dev) · [Supabase](https://supabase.com) ·
[Lucide](https://lucide.dev) (ISC) · [unpdf](https://github.com/unjs/unpdf) ·
[Google Fonts](https://fonts.google.com) (Outfit, Inter, Patrick Hand, SIL Open Font License)

## License

© 2026 Vinay Sharma. All rights reserved.
