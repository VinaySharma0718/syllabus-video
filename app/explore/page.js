"use client";
// app/explore/page.js — "/explore": courses that students chose to share with everyone.
// Anyone can browse and watch them, logged in or not.
import { useState } from "react";
import Link from "next/link";
import { ArrowRight, BookOpen, Play, Search, User } from "lucide-react";
import { usePublicCourses } from "@/lib/library";
import { BooksDoodle } from "@/components/landing/Doodles";

export default function ExplorePage() {
  const { status, courses } = usePublicCourses();
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const shown = q
    ? courses.filter(
        (c) =>
          c.course.toLowerCase().includes(q) ||
          c.ownerName.toLowerCase().includes(q) ||
          c.topics.some((t) => t.title.toLowerCase().includes(q))
      )
    : courses;

  return (
    <div className="container app-main">
      <div className="page-head">
        <span className="eyebrow">Explore</span>
        <h1 style={{ marginTop: 12 }}>Learn from shared courses.</h1>
        <p>Courses other students made public. Open one and watch its lessons, no upload needed.</p>
      </div>

      <label className="search-field">
        <Search size={18} />
        <input
          type="search"
          placeholder="Search courses, topics or people…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="Search shared courses"
        />
      </label>

      {status === "loading" ? (
        <div className="loading" role="status"><span className="spinner" aria-hidden="true" /> Loading shared courses…</div>
      ) : status === "unavailable" ? (
        <div className="empty"><p>Sharing isn&apos;t set up on this copy of LUMA.</p></div>
      ) : status === "error" ? (
        <p className="alert alert-error" role="alert">Couldn&apos;t load shared courses. Please refresh the page.</p>
      ) : shown.length === 0 ? (
        <div className="empty">
          <BooksDoodle style={{ width: 120 }} />
          <h2 style={{ fontSize: "1.4rem", marginTop: 12 }}>{q ? "No matches." : "Nothing shared yet."}</h2>
          <p>{q ? "Try a different search." : "Be the first: upload a syllabus and choose “Everyone”."}</p>
          {!q && <Link href="/upload" className="btn btn-primary">Upload a syllabus</Link>}
        </div>
      ) : (
        <ul className="topic-grid stagger">
          {shown.map((c, i) => (
            <li key={c.id} style={{ "--i": Math.min(i, 12) }}>
              <Link href={`/topics?s=${encodeURIComponent(c.id)}`} className="topic-card">
                <div className="topic-card-top">
                  <span className="topic-num"><BookOpen size={18} /></span>
                  {c.ownerName && <span className="pill-tag"><User size={12} /> {c.ownerName}</span>}
                </div>
                <h3>{c.course || "Untitled course"}</h3>
                <p>{c.topics.slice(0, 4).map((t) => t.title).join(" · ")}{c.topics.length > 4 ? " …" : ""}</p>
                <span className="topic-cta" style={{ justifyContent: "space-between", width: "100%" }}>
                  <span className="muted" style={{ fontWeight: 500, display: "inline-flex", gap: 6, alignItems: "center" }}>
                    {c.topics.length} topics · <Play size={14} /> {c.lessonCount} lessons
                  </span>
                  <span className="pill">Open <ArrowRight size={16} /></span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
