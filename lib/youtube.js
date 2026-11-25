// lib/youtube.js — YouTube link helpers (safe to use on server and in the browser).

/** Accepts only real YouTube video links; returns the canonical URL or null. */
export function canonicalYouTube(raw) {
  let u;
  const text = String(raw || "").trim();
  try {
    // Accept links pasted without "https://" too.
    u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(text) ? text : `https://${text}`);
  } catch {
    return null;
  }
  if (u.protocol !== "https:" && u.protocol !== "http:") return null;
  const host = u.hostname.toLowerCase().replace(/^(www|m)\./, "");
  let id = null;
  if (host === "youtube.com") {
    if (u.pathname === "/watch") id = u.searchParams.get("v");
    else {
      const m = u.pathname.match(/^\/(shorts|live|embed)\/([A-Za-z0-9_-]{11})\/?$/);
      if (m) id = m[2];
    }
  } else if (host === "youtu.be") {
    id = u.pathname.slice(1).split("/")[0];
  }
  return id && /^[A-Za-z0-9_-]{11}$/.test(id) ? `https://www.youtube.com/watch?v=${id}` : null;
}


/** The 11-character video id from a canonical link (for thumbnails and the embedded player). */
export const youTubeId = (url) => (String(url || "").match(/[?&]v=([A-Za-z0-9_-]{11})$/) || [])[1] || null;
