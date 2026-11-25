"use client";
// components/SiteHeader.js — the top bar. Landing page: marketing links. Inside the app:
// Explore · My library · New syllabus. Right side: Log in / Sign up, or your account.
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowRight, Menu } from "lucide-react";
import Logo from "./ui/Logo";
import { accountsEnabled, isAdmin, useAuth } from "@/lib/auth";

const MARKETING = [
  { href: "/#how-it-works", label: "How it works" },
  { href: "/#features", label: "Features" },
  { href: "/#faq", label: "FAQ" },
  { href: "/explore", label: "Explore" },
];
const APP = [
  { href: "/explore", label: "Explore" },
  { href: "/history", label: "My library" },
  { href: "/resources", label: "My resources" },
  { href: "/upload", label: "New syllabus" },
];

export default function SiteHeader() {
  const pathname = usePathname();
  const auth = useAuth();
  const isLanding = pathname === "/";
  const links = [...(isLanding ? MARKETING : APP)];
  if (isAdmin(auth)) links.push({ href: "/admin", label: "Admin" });
  const [scrolled, setScrolled] = useState(false);
  const menuRef = useRef(null);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  const closeMenu = () => menuRef.current?.removeAttribute("open");

  const loggedIn = auth.status === "ready" && auth.user;
  const name = auth.profile?.display_name || auth.user?.email?.split("@")[0] || "";
  const accountLinks = !accountsEnabled ? null : loggedIn ? (
    <Link href="/account" className="avatar-chip" title={auth.user.email}>
      <span className="avatar">{(name[0] || "?").toUpperCase()}</span>
      <span className="avatar-name">{name}</span>
    </Link>
  ) : auth.status === "ready" ? (
    <>
      <Link href="/login" className="btn btn-sm nav-login">Log in</Link>
      {!isLanding && <Link href="/signup" className="btn btn-primary btn-sm">Sign up</Link>}
    </>
  ) : null;

  return (
    <header className={`site-header ${scrolled ? "scrolled" : ""}`}>
      <div className="container header-inner">
        <Logo />
        <nav className="nav" aria-label="Main">
          <ul className="nav-links">
            {links.map((l) => (
              <li key={l.href}>
                <Link href={l.href} aria-current={pathname === l.href ? "page" : undefined}>
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
          {/* Landing page: the main button first, then your account at the far right.
              Logged in, the main button takes you back to your library. */}
          {isLanding && (
            <Link href={loggedIn ? "/history" : "/upload"} className="btn btn-primary btn-sm nav-cta">
              {loggedIn ? "My library" : "Start learning"} <ArrowRight size={16} className="arrow" />
            </Link>
          )}
          <div className="nav-account">{accountLinks}</div>
          <details className="menu" ref={menuRef}>
            <summary aria-label="Open menu"><Menu size={24} /></summary>
            <div className="menu-panel">
              {accountsEnabled && !loggedIn && auth.status === "ready" && (
                <div className="menu-auth">
                  <Link href="/login" className="btn btn-sm" onClick={closeMenu}>Log in</Link>
                  <Link href="/signup" className="btn btn-primary btn-sm" onClick={closeMenu}>Sign up</Link>
                </div>
              )}
              {links.map((l) => (
                <Link key={l.href} href={l.href} onClick={closeMenu}>{l.label}</Link>
              ))}
              {accountsEnabled && loggedIn && (
                <Link href="/account" onClick={closeMenu}>Account ({name})</Link>
              )}
              {isLanding && (
                <Link href={loggedIn ? "/history" : "/upload"} className="btn btn-primary btn-sm" onClick={closeMenu}>
                  {loggedIn ? "My library" : "Start learning"}
                </Link>
              )}
            </div>
          </details>
        </nav>
      </div>
    </header>
  );
}
