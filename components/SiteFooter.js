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
              LUMA turns course syllabi into narrated, animated whiteboard lessons, so you can
              see what you&apos;re learning.
            </p>
          </div>
          <ul className="footer-links">
            <li><Link href="/">Home</Link></li>
            <li><Link href="/#features">Features</Link></li>
            <li><Link href="/#how-it-works">How It Works</Link></li>
            <li><a href="https://github.com/VinaySharma0718/syllabus-video" target="_blank" rel="noopener noreferrer">GitHub</a></li>
            <li><a href="https://github.com/VinaySharma0718" target="_blank" rel="noopener noreferrer">Contact</a></li>
          </ul>
        </div>
        <div className="footer-bottom">
          <span>© 2026 LUMA. All rights reserved.</span>
          <span>Made for curious students.</span>
        </div>
      </div>
    </footer>
  );
}
