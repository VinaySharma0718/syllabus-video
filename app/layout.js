// app/layout.js — the "frame" around every page: <html>, <body>, the header.
// Next.js wraps every page.js inside this automatically.
import "./globals.css";
import Link from "next/link";
import { Patrick_Hand } from "next/font/google";

// A free handwriting font from Google Fonts. Next.js downloads it at build time and serves it
// from our own site, so visitors' browsers never contact Google for it (better privacy).
const handwriting = Patrick_Hand({ weight: "400", subsets: ["latin"], variable: "--font-hand" });

// Next.js turns this into the <title> and description tags for search engines and tabs.
export const metadata = {
  title: "Syllabus Video",
  description: "Upload a syllabus PDF and get narrated slideshows for each topic.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" className={handwriting.variable}>
      <body>
        <header className="site-header">
          {/* <Link> is Next.js's version of <a>: it switches pages without a full reload. */}
          <Link href="/" className="brand">
            🎓 Syllabus Video
          </Link>
          <nav className="site-nav">
            <Link href="/">New upload</Link>
            <Link href="/history">History</Link>
          </nav>
        </header>
        {/* "children" is whichever page.js matches the current URL. */}
        <main className="container">{children}</main>
      </body>
    </html>
  );
}
