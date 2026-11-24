"use client";
// components/study/usePrint.js — "Download as PDF" without any extra library or server:
// we render a clean A4 version of the content into a special <div id="print-root">, open the
// browser's print dialog (where students choose "Save as PDF"), then remove it again.
// globals.css hides everything except #print-root when printing.
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

export default function usePrint() {
  const [content, setContent] = useState(null);

  useEffect(() => {
    if (!content) return;
    const done = () => setContent(null);
    window.addEventListener("afterprint", done);
    // Give the browser a moment to lay out the page (and load fonts) before printing.
    const t = setTimeout(() => window.print(), 350);
    return () => {
      clearTimeout(t);
      window.removeEventListener("afterprint", done);
    };
  }, [content]);

  const portal =
    content && typeof document !== "undefined"
      ? createPortal(<div id="print-root">{content}</div>, document.body)
      : null;

  return { print: setContent, portal };
}
