// app/layout.js — the frame around every page: fonts, header, footer.
// Next.js wraps every page.js inside this automatically.
import "./globals.css";
import { Inter, Outfit, Patrick_Hand } from "next/font/google";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import GuestImporter from "@/components/GuestImporter";

// Free Google Fonts. Next.js downloads them at build time and serves them from our own site,
// so visitors' browsers never contact Google for them (faster and more private).
const outfit = Outfit({ subsets: ["latin"], variable: "--font-outfit", display: "swap" }); // headings
const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" }); // body text
const handwriting = Patrick_Hand({ weight: "400", subsets: ["latin"], variable: "--font-hand-raw", display: "swap" }); // whiteboard

export const metadata = {
  title: "LUMa — Turn your syllabus into something you can see",
  description:
    "LUMa turns your course syllabus into narrated, animated whiteboard lessons. Upload a PDF, pick a topic, and watch it come to life.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" className={`${outfit.variable} ${inter.variable} ${handwriting.variable}`}>
      <head>
        {/* Public (non-secret) settings for the browser's Supabase client; see lib/supabase.js. */}
        <meta name="luma-supabase-url" content={process.env.NEXT_PUBLIC_SUPABASE_URL || ""} />
        <meta name="luma-supabase-key" content={process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || ""} />
      </head>
      <body>
        <SiteHeader />
        {/* "children" is whichever page.js matches the current URL. */}
        <main>{children}</main>
        <SiteFooter />
        {/* Moves guest courses into your account when you log in. */}
        <GuestImporter />
      </body>
    </html>
  );
}
