// components/ui/Logo.js — LUMA's logo: a hand-drawn open book with a little spark of light
// ("luma" = light), plus the wordmark. Pure SVG, so it's sharp at any size.
import Link from "next/link";

export function LogoMark({ className = "logo-mark" }) {
  return (
    <svg className={className} viewBox="0 0 48 48" fill="none" aria-hidden="true">
      {/* the open book, black outline with a light-blue left page */}
      <path d="M24 15c-4.5-3.2-10.5-4-16-3v24c5.5-1 11.5-.2 16 3" fill="#A8D4F5" />
      <path d="M24 15c-4.5-3.2-10.5-4-16-3v24c5.5-1 11.5-.2 16 3V15Z" stroke="#111" strokeWidth="2.4" strokeLinejoin="round" />
      <path d="M24 15c4.5-3.2 10.5-4 16-3v24c-5.5-1-11.5-.2-16 3" stroke="#111" strokeWidth="2.4" strokeLinejoin="round" />
      <path d="M29 20.5c2.6-1 5.2-1.3 7.5-1.1M29 26c2.6-1 5.2-1.3 7.5-1.1" stroke="#111" strokeWidth="2.2" strokeLinecap="round" />
      {/* the spark above the spine */}
      <path d="M24 2.5v4.5M18.2 4.8l1.9 3.4M29.8 4.8l-1.9 3.4" stroke="#111" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}

export default function Logo({ href = "/" }) {
  return (
    <Link href={href} className="logo" aria-label="LUMA home">
      <LogoMark />
      <span className="logo-word">LUMA</span>
    </Link>
  );
}
