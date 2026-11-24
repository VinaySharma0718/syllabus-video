"use client";
// components/GuestImporter.js — when someone logs in (or signs up), move everything they did
// as a guest (courses, lessons) from this browser into their account, automatically, and show
// a small notice. Rendered once in app/layout.js so it works on every page.
import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { importLocalCourses } from "@/lib/library";
import { readHistorySnapshot } from "@/lib/history";

export default function GuestImporter() {
  const auth = useAuth();
  const [message, setMessage] = useState("");
  const handledFor = useRef(null); // the user we already handled (run once per login)

  useEffect(() => {
    if (auth.status !== "ready" || !auth.user || handledFor.current === auth.user.id) return;
    handledFor.current = auth.user.id;
    if (readHistorySnapshot().syllabi.length === 0) return; // nothing saved as a guest
    importLocalCourses(auth)
      .then((n) => n > 0 && setMessage(`Saved ${n} ${n === 1 ? "course" : "courses"} from this device to your account.`))
      .catch((e) => {
        console.error("Moving guest courses failed:", e?.message || e);
        setMessage("Some courses from this device couldn't be moved yet. You can import them from My library.");
      });
  }, [auth]);

  useEffect(() => {
    if (!message) return;
    const t = setTimeout(() => setMessage(""), 7000);
    return () => clearTimeout(t);
  }, [message]);

  if (!message) return null;
  return (
    <div className="toast" role="status">
      <span>{message}</span>
      <button type="button" className="icon-btn" aria-label="Dismiss" onClick={() => setMessage("")}>
        <X size={16} />
      </button>
    </div>
  );
}
