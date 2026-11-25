// app/page.js — LUMa's landing page at "/". A server component (no "use client"): it's static
// content, so Next.js can pre-build it into fast HTML. Only <Reveal> and the whiteboard preview
// run in the browser.
//
// Design notes: one highlighted word (in the hero) instead of on every heading, real product UI
// instead of an icon grid, and plain, specific copy.
import Link from "next/link";
import {
  ArrowRight, ChevronLeft, ChevronRight, CircleCheck, FileText, Film, Layers, ListChecks, Network,
  NotebookPen, Pause, PenLine, PlayCircle, Presentation, Settings2,
} from "lucide-react";
import Reveal from "@/components/ui/Reveal";
import HeroIllustration from "@/components/landing/HeroIllustration";
import { ArrowDoodle, BulbDoodle, ChooseDoodle, UploadDoodle, WatchDoodle } from "@/components/landing/Doodles";
import WhiteboardSlide from "@/components/Whiteboard";

const STEPS = [
  { title: "Add your material", text: "A syllabus PDF, your own notes and slides, or a lecture video. Whatever your course gave you.", Art: UploadDoodle },
  { title: "Choose a topic", text: "LUMa finds every topic, puts them in order, and maps how they connect.", Art: ChooseDoodle },
  { title: "Watch, then test yourself", text: "Each topic becomes a narrated whiteboard lesson, with a quiz, flashcards and notes to follow.", Art: WatchDoodle },
];

const INPUTS = [
  { Icon: FileText, title: "A syllabus PDF", text: "The course outline your teacher gave you." },
  { Icon: Presentation, title: "Your notes and slides", text: "PDF, Word, PowerPoint or text, up to 5 files at once." },
  { Icon: PlayCircle, title: "A YouTube lecture", text: "Paste a link to any public video." },
  { Icon: Film, title: "Your own recording", text: "A lecture video or audio file, up to 50 MB." },
];

const OUTPUTS = [
  { Icon: PenLine, title: "Whiteboard lessons", text: "Drawn and narrated, slide by slide." },
  { Icon: Network, title: "Mind maps", text: "Every idea and how it connects." },
  { Icon: ListChecks, title: "Quizzes", text: "With instant feedback and explanations." },
  { Icon: Layers, title: "Flashcards", text: "A recall game that adapts to you." },
  { Icon: FileText, title: "Summaries", text: "Key points and terms on one page." },
  { Icon: NotebookPen, title: "Exam notes", text: "A4 cheat sheets, open-note and short notes." },
];

const FAQ = [
  { q: "Is LUMa free?", a: "Yes. You can try it without an account. A free account saves your courses and progress, and gives you a daily allowance of 3 new courses and 10 new lessons. Watching saved and shared lessons never counts." },
  { q: "Do I need an account?", a: "No. As a guest your work is saved on this device. Create an account to use it on any device, upload your own notes and videos, and share courses. Anything you made as a guest moves into your account automatically." },
  { q: "What can I upload?", a: "Syllabus PDFs (up to 4 MB), your own PDF, Word, PowerPoint and text files (up to 20 MB each), public YouTube links, and video or audio recordings up to 50 MB. Scanned pages (photos of text) aren't supported yet." },
  { q: "Is my material private?", a: "Yes. Files are read and then deleted; only the text is kept, privately, in your account. Each course is \"Just me\" unless you choose to share it. Shared courses show topics and lessons, never your files or notes." },
  { q: "How accurate are the lessons?", a: "Lessons are written by AI (Google Gemini) from your material, and they're usually accurate, but AI can make mistakes. Use LUMa to understand and revise, and check important facts against your course materials." },
  { q: "Which browser works best?", a: "Any modern browser works. Narration uses your browser's built-in voices: Microsoft Edge has the most natural free voices, and Chrome works well too. You can always read the transcript instead." },
];

// A real slide, rendered by the same component the lesson player uses.
const SAMPLE_SLIDE = {
  title: "The Water Cycle",
  icons: ["sun", "cloud-rain", "waves"],
  bullets: ["The sun heats water until it evaporates", "Vapour cools and condenses into clouds", "Rain returns it to rivers and oceans"],
  highlight: "Nothing is lost",
  narration: "",
};

const SAMPLE_TOPICS = [
  { n: "03", title: "Cell Structure", note: "Slide 4 of 6" },
  { n: "04", title: "Photosynthesis", note: "Ready" },
];

export default function LandingPage() {
  return (
    <>
      {/* ---------- Hero ---------- */}
      <section className="hero" id="home">
        <div className="container hero-grid">
          <div className="hero-copy">
            <h1 className="hero-in" style={{ "--delay": "0.05s" }}>
              Your syllabus,
              <br />
              <span className="marker">reimagined.</span>
            </h1>
            <p className="hero-lead hero-in" style={{ "--delay": "0.12s" }}>
              Turn a syllabus, your notes and slides, or a lecture video into narrated whiteboard
              lessons, then lock it in with quizzes, flashcards, mind maps and exam-ready notes.
            </p>
            <div className="hero-actions hero-in" style={{ "--delay": "0.2s" }}>
              <Link href="/upload" className="btn btn-primary btn-lg">
                Start learning <ArrowRight size={18} className="arrow" />
              </Link>
              <Link href="/#how-it-works" className="text-link hero-secondary">
                See how it works
              </Link>
            </div>
            <p className="hero-note hero-in" style={{ "--delay": "0.28s" }}>
              Free for students. Try it without an account.
            </p>
          </div>
          <div className="hero-art">
            <div className="hero-art-bg" aria-hidden="true" />
            <HeroIllustration />
          </div>
        </div>
      </section>

      {/* ---------- How it works ---------- */}
      <section className="section" id="how-it-works">
        <div className="container">
          <Reveal className="section-head center">
            <h2 className="section-title">From course material to understanding.</h2>
            <p className="section-lead">Three steps, about a minute.</p>
          </Reveal>
          <ol className="steps">
            {STEPS.map(({ title, text, Art }, i) => (
              <Reveal as="li" key={title} delay={i * 0.1} className="step">
                <div className="step-art">
                  <span className="step-num">{i + 1}</span>
                  <Art />
                </div>
                <h3>{title}</h3>
                <p>{text}</p>
                {i < STEPS.length - 1 && <ArrowDoodle className="step-connector" />}
              </Reveal>
            ))}
          </ol>
        </div>
      </section>

      {/* ---------- What goes in, what comes out ---------- */}
      <section className="section" id="what-you-get" style={{ paddingTop: 0 }}>
        <div className="container">
          <Reveal className="section-head center">
            <h2 className="section-title">Bring anything. Get everything.</h2>
            <p className="section-lead">Start from whatever your course gave you. LUMa turns it into a full set of study tools.</p>
          </Reveal>
          <div className="io">
            <Reveal className="io-col">
              <h3 className="io-head">You bring</h3>
              <ul className="io-list">
                {INPUTS.map(({ Icon, title, text }) => (
                  <li key={title}>
                    <span className="io-icon"><Icon size={20} /></span>
                    <span><strong>{title}</strong><span>{text}</span></span>
                  </li>
                ))}
              </ul>
            </Reveal>
            <div className="io-arrow" aria-hidden="true"><ArrowDoodle /></div>
            <Reveal className="io-col" delay={0.1}>
              <h3 className="io-head">LUMa makes</h3>
              <ul className="io-grid">
                {OUTPUTS.map(({ Icon, title, text }) => (
                  <li key={title}>
                    <span className="io-icon blue"><Icon size={20} /></span>
                    <strong>{title}</strong>
                    <span>{text}</span>
                  </li>
                ))}
              </ul>
            </Reveal>
          </div>
        </div>
      </section>

      {/* ---------- Features: the real product, not an icon grid ---------- */}
      <section className="section section-soft" id="features">
        <div className="container">
          <Reveal className="section-head">
            <h2 className="section-title">Built for the way you actually study.</h2>
          </Reveal>

          <div className="showcase">
            <Reveal className="showcase-row">
              <div className="showcase-copy">
                <span className="showcase-num">01</span>
                <h3>A whiteboard that draws as it explains.</h3>
                <p>
                  Every lesson is sketched stroke by stroke while the narrator talks, so you watch each
                  idea take shape instead of reading a wall of text.
                </p>
              </div>
              <div className="showcase-media" aria-hidden="true">
                <div className="preview-board">
                  <WhiteboardSlide slide={SAMPLE_SLIDE} slideIndex={0} revealTarget={0} instant />
                </div>
              </div>
            </Reveal>

            <Reveal className="showcase-row reverse">
              <div className="showcase-copy">
                <span className="showcase-num">02</span>
                <h3>Narration you can follow at your own pace.</h3>
                <p>
                  Choose a voice, slow it down or speed it up, and read along with captions. Pause any
                  time and pick up exactly where you stopped.
                </p>
              </div>
              <div className="showcase-media" aria-hidden="true">
                <div className="preview-stack">
                  <div className="caption-bar">
                    <span className="cc">CC</span>
                    <span>Vapour cools as it rises, and condenses into tiny droplets that form clouds.</span>
                  </div>
                  <div className="controls">
                    <div className="controls-group main">
                      <span className="icon-btn"><ChevronLeft size={22} /></span>
                      <span className="play-btn"><Pause size={24} fill="currentColor" /></span>
                      <span className="icon-btn"><ChevronRight size={22} /></span>
                      <span className="slide-counter">2 / 6</span>
                    </div>
                    <div className="controls-group">
                      <div className="speed-group">
                        <span className="speed-pill">0.75×</span>
                        <span className="speed-pill active">1×</span>
                        <span className="speed-pill">1.25×</span>
                      </div>
                      <span className="icon-btn"><Settings2 size={20} /></span>
                    </div>
                  </div>
                </div>
              </div>
            </Reveal>

            <Reveal className="showcase-row">
              <div className="showcase-copy">
                <span className="showcase-num">03</span>
                <h3>Your whole course, organised.</h3>
                <p>
                  Every topic from your syllabus in one place, with your progress saved. Keep a course
                  to yourself or share it so classmates can learn from it too.
                </p>
              </div>
              <div className="showcase-media" aria-hidden="true">
                <div className="preview-stack">
                  {SAMPLE_TOPICS.map((t) => (
                    <div key={t.n} className="topic-card preview-card">
                      <div className="topic-card-top">
                        <span className="topic-num">{t.n}</span>
                        <span className="badge"><CircleCheck size={13} /> {t.note}</span>
                      </div>
                      <h3>{t.title}</h3>
                    </div>
                  ))}
                </div>
              </div>
            </Reveal>
          </div>
        </div>
      </section>

      {/* ---------- Questions ---------- */}
      <section className="section section-soft" id="faq">
        <div className="container container-narrow">
          <Reveal className="section-head center">
            <h2 className="section-title">Questions, answered.</h2>
          </Reveal>
          <Reveal className="faq">
            {FAQ.map(({ q, a }) => (
              <details key={q}>
                <summary>{q}</summary>
                <p>{a}</p>
              </details>
            ))}
          </Reveal>
        </div>
      </section>

      {/* ---------- Closing call to action ---------- */}
      <section className="section">
        <div className="container">
          <Reveal className="cta">
            <BulbDoodle className="cta-doodle right float" />
            <h2>Ready to see learning differently?</h2>
            <p>Your next lesson is one upload away.</p>
            <Link href="/upload" className="btn btn-primary btn-lg">
              Get started <ArrowRight size={18} className="arrow" />
            </Link>
          </Reveal>
        </div>
      </section>
    </>
  );
}
