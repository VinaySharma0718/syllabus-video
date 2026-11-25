// next.config.mjs — settings for the Next.js framework itself.
// ".mjs" means "this file uses modern import/export syntax".

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Don't advertise which framework we run ("X-Powered-By: Next.js").
  poweredByHeader: false,
  experimental: {
    // Kept from the original project setup (lets `next dev` keep AGENTS.md up to date).
    agentFeedback: true,
  },
  // cacheComponents is deliberately OFF. With it on, Next.js keeps recently visited pages
  // mounted-but-hidden in the background. LUMa doesn't use its caching features, and keeping
  // heavy pages (whiteboards, mind maps) alive made the app feel sluggish and glitchy.

  // Security headers sent with every response. Each one closes a common browser hole.
  async headers() {
    return [
      {
        source: "/:path*", // every URL in the app
        headers: [
          // Stops browsers from "guessing" a file's type (e.g. treating text as a script).
          { key: "X-Content-Type-Options", value: "nosniff" },
          // Stops other sites from showing our app inside an invisible frame (clickjacking).
          { key: "X-Frame-Options", value: "DENY" },
          // When a user clicks a link away, only send our domain name, not full URLs.
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          // We never need the camera, microphone or location, so switch them off entirely.
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
          // Content Security Policy (the parts that don't fight Next.js's own inline scripts):
          // no embedding in frames, no plugins, forms may only post to us, <base> can't be hijacked.
          {
            key: "Content-Security-Policy",
            value: "frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'self'; upgrade-insecure-requests",
          },
          // Keep our pages in their own browsing context (protects against window.opener tricks).
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
          // Always use HTTPS for two years, including subdomains.
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
        ],
      },
    ];
  },
};

export default nextConfig;
