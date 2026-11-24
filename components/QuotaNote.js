"use client";
// components/QuotaNote.js — "7 of 10 new lessons left today". Shows the daily allowance so
// students know where they stand (watching saved or shared lessons never counts).
import Link from "next/link";
import { Gauge } from "lucide-react";
import { useQuota } from "@/lib/library";

const NOUNS = { upload: "syllabus uploads", lesson: "new lessons" };
const GUEST = { upload: 2, lesson: 5 }; // keep in sync with GUEST_LIMITS in lib/quota.js

export default function QuotaNote({ kind }) {
  const { status, quota } = useQuota();
  if (status === "guest") {
    return (
      <span className="quota-note">
        <Gauge size={15} /> Guests get {GUEST[kind]} {NOUNS[kind]} a day.{" "}
        <Link href="/signup">Sign up free</Link> for more.
      </span>
    );
  }
  if (status !== "ready") return null;
  if (quota.unlimited) {
    return <span className="quota-note"><Gauge size={15} /> Unlimited (admin)</span>;
  }
  const used = kind === "upload" ? quota.uploads_used : quota.lessons_used;
  const limit = kind === "upload" ? quota.uploads_limit : quota.lessons_limit;
  const left = Math.max(0, limit - used);
  return (
    <span className={`quota-note ${left === 0 ? "empty" : ""}`}>
      <Gauge size={15} /> {left} of {limit} {NOUNS[kind]} left today
    </span>
  );
}
