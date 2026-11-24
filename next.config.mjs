// next.config.mjs — settings for the Next.js framework itself.
// ".mjs" means "this file uses modern import/export syntax".

/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: {
    // Kept from the original project setup (lets `next dev` keep AGENTS.md up to date).
    agentFeedback: true,
  },
  // Kept from create-next-app. With this on, Next.js keeps recently visited pages
  // mounted-but-hidden, so components must clean up (our SlidePlayer stops speech).
  cacheComponents: true,
  partialPrefetching: true,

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
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
};

export default nextConfig;
