// components/SiteFooter.js — logo, a one-line description, links, copyright.
import Link from "next/link";
import Logo from "./ui/Logo";

export default function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="container">
        <div className="footer-grid">
          <div>
            <Logo />
            <p className="footer-about">
              Narrated whiteboard lessons, quizzes, flashcards, mind maps and notes, made from your course material.
            </p>
          </div>
          <ul className="footer-links">
            <li><Link href="/#how-it-works">How it works</Link></li>
            <li><Link href="/#features">Features</Link></li>
            <li><Link href="/explore">Explore</Link></li>
            <li><Link href="/upload">Start learning</Link></li>
            <li><Link href="/history">My library</Link></li>
          </ul>
        </div>
        <div className="footer-bottom">
          <span>© 2026 LUMa. All rights reserved.</span>
          <span>Made for students.</span>
        </div>
      </div>
    </footer>
  );
}
