// app/page.js — LUMA's landing page at "/". A server component (no "use client"): it's static
// content, so Next.js can pre-build it into fast HTML. Only <Reveal> runs in the browser.
import Link from "next/link";
import {
  ArrowRight,
  AudioLines,
  Gauge,
  ListTree,
  PenLine,
  Shapes,
  Sparkles,
  ShieldCheck,
} from "lucide-react";
import Reveal from "@/components/ui/Reveal";
import HeroIllustration from "@/components/landing/HeroIllustration";
import {
  ArrowDoodle,
  BooksDoodle,
  BulbDoodle,
  ChooseDoodle,
  UploadDoodle,
  WatchDoodle,
} from "@/components/landing/Doodles";

const STEPS = [
  { title: "Upload your syllabus", text: "Upload your course syllabus in PDF format.", Art: UploadDoodle },
  { title: "Choose your topic", text: "LUMA automatically identifies the topics covered in your course.", Art: ChooseDoodle },
  { title: "Watch and learn", text: "Generate narrated whiteboard lessons with animated drawings and explanations.", Art: WatchDoodle },
];

const FEATURES = [
  { Icon: Sparkles, title: "AI-Powered Lessons", text: "Generate structured lessons from your course syllabus." },
  { Icon: PenLine, title: "Animated Whiteboards", text: "Watch concepts being illustrated as they are explained." },
  { Icon: AudioLines, title: "Natural Narration", text: "Listen to lessons using browser-based speech synthesis." },
  { Icon: Shapes, title: "Visual Explanations", text: "Understand difficult concepts through drawings and diagrams." },
  { Icon: ListTree, title: "Structured Learning", text: "Break an entire course into manageable topics." },
  { Icon: Gauge, title: "Learn at Your Pace", text: "Navigate slides and control lesson playback." },
];

export default function LandingPage() {
  return (
    <>
      {/* ---------- Hero (split screen) ---------- */}
      <section className="hero" id="home">
        <div className="container hero-grid">
          <div className="hero-copy">
            <div className="hero-in">
              <span className="eyebrow">
                <Sparkles size={15} /> AI-powered visual learning
              </span>
            </div>
            <div className="hero-in" style={{ "--delay": "0.08s" }}>
              <h1>
                Your syllabus,
                <br />
                <span className="marker">reimagined.</span>
              </h1>
            </div>
            <div className="hero-in" style={{ "--delay": "0.16s" }}>
              <p className="hero-lead">
                Turn your course materials into engaging, narrated whiteboard lessons. Upload your
                syllabus, choose a topic, and let LUMA bring learning to life.
              </p>
            </div>
            <div className="hero-in hero-actions" style={{ "--delay": "0.24s" }}>
              <Link href="/upload" className="btn btn-primary btn-lg">
                Start Learning <ArrowRight size={18} className="arrow" />
              </Link>
              <Link href="/#how-it-works" className="btn btn-lg">
                See How It Works
              </Link>
            </div>
            <div className="hero-in" style={{ "--delay": "0.32s" }}>
              <p className="hero-note">
                <ShieldCheck size={18} /> Free to use · No account needed · Your files aren&apos;t stored
              </p>
            </div>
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
            <span className="eyebrow">How it works</span>
            <h2 className="section-title">
              From syllabus to <span className="marker">understanding.</span>
            </h2>
          </Reveal>
          <ol className="steps">
            {STEPS.map(({ title, text, Art }, i) => (
              <Reveal as="li" key={title} delay={i * 0.12} className="step">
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

      {/* ---------- Features ---------- */}
      <section className="section section-soft" id="features">
        <div className="container">
          <Reveal className="section-head">
            <span className="eyebrow">Features</span>
            <h2 className="section-title">
              Everything you need to <span className="marker">understand</span> better.
            </h2>
          </Reveal>
          <ul className="features">
            {FEATURES.map(({ Icon, title, text }, i) => (
              <Reveal as="li" key={title} delay={(i % 3) * 0.08} className="feature">
                <div className="feature-icon">
                  <Icon size={24} strokeWidth={2} />
                </div>
                <h3>{title}</h3>
                <p>{text}</p>
              </Reveal>
            ))}
          </ul>
        </div>
      </section>

      {/* ---------- About ---------- */}
      <section className="section" id="about">
        <div className="container about">
          <Reveal>
            <span className="eyebrow">About LUMA</span>
            <h2 className="section-title">
              Learning should be something you can <span className="marker">see.</span>
            </h2>
          </Reveal>
          <Reveal delay={0.1} className="about-copy">
            <p>
              A syllabus tells you <em>what</em> you&apos;ll study, but rarely helps you picture it.
              LUMA reads your course outline, finds the topics inside it, and explains each one the
              way a great tutor would at a whiteboard: drawing as they talk.
            </p>
            <p>
              It runs on free tools: your PDF is read in memory and never saved (only its text is
              sent to Google&apos;s Gemini to plan lessons), your lessons are kept on your own device,
              and narration uses your browser&apos;s built-in voice.
            </p>
            <div className="about-facts">
              <div className="fact"><strong>3</strong><span>steps from PDF to lesson</span></div>
              <div className="fact"><strong>5–8</strong><span>slides per lesson</span></div>
              <div className="fact"><strong>$0</strong><span>to use, no sign-up</span></div>
            </div>
          </Reveal>
        </div>
      </section>

      {/* ---------- Final CTA ---------- */}
      <section className="section" style={{ paddingTop: 0 }}>
        <div className="container">
          <Reveal className="cta">
            <BulbDoodle className="cta-doodle right float" />
            <BooksDoodle className="cta-doodle left float d2" />
            <h2>Ready to see learning differently?</h2>
            <p>Your next lesson is just one upload away.</p>
            <Link href="/upload" className="btn btn-primary btn-lg">
              Get Started <ArrowRight size={18} className="arrow" />
            </Link>
          </Reveal>
        </div>
      </section>
    </>
  );
}
