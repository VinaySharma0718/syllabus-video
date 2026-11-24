"use client";
// components/SiteHeader.js — the top bar. On the landing page it shows the marketing links
// (How It Works, Features, About); inside the app it shows Library + New syllabus.
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowRight, Menu } from "lucide-react";
import Logo from "./ui/Logo";

const MARKETING = [
  { href: "/", label: "Home" },
  { href: "/#how-it-works", label: "How It Works" },
  { href: "/#features", label: "Features" },
  { href: "/#about", label: "About" },
];
const APP = [
  { href: "/upload", label: "New syllabus" },
  { href: "/history", label: "My library" },
];

export default function SiteHeader() {
  const pathname = usePathname();
  const isLanding = pathname === "/";
  const links = isLanding ? MARKETING : APP;
  const [scrolled, setScrolled] = useState(false);
  const menuRef = useRef(null);

  // Show a thin border under the header once the page is scrolled.
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Close the mobile menu after choosing a link.
  const closeMenu = () => menuRef.current?.removeAttribute("open");

  return (
    <header className={`site-header ${scrolled ? "scrolled" : ""}`}>
      <div className="container header-inner">
        <Logo />
        <nav className="nav" aria-label="Main">
          <ul className="nav-links">
            {links.map((l) => (
              <li key={l.href}>
                <Link href={l.href} aria-current={!isLanding && pathname === l.href ? "page" : undefined}>
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
          {isLanding && (
            <Link href="/upload" className="btn btn-primary btn-sm">
              Start Learning <ArrowRight size={16} className="arrow" />
            </Link>
          )}
          {/* Small screens: the links fold into a menu (a native <details>, no extra code). */}
          <details className="menu" ref={menuRef}>
            <summary aria-label="Open menu">
              <Menu size={24} />
            </summary>
            <div className="menu-panel">
              {links.map((l) => (
                <Link key={l.href} href={l.href} onClick={closeMenu}>
                  {l.label}
                </Link>
              ))}
              {isLanding && (
                <Link href="/upload" className="btn btn-primary btn-sm" onClick={closeMenu}>
                  Start Learning
                </Link>
              )}
            </div>
          </details>
        </nav>
      </div>
    </header>
  );
}
