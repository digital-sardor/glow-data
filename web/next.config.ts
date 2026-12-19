import type { NextConfig } from "next";

const config: NextConfig = {
  agentRules: false,
  async headers() {
    return [{
      source: "/glow-worker.js",
      headers: [
        { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
        { key: "Content-Security-Policy", value: "default-src 'none'; connect-src 'self'" },
      ],
    }, {
      source: "/:path*",
      headers: [
        { key: "X-Frame-Options", value: "DENY" },
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=()" },
      ],
    }];
  },
  // `npm run fast` builds the production copy into its own folder, so it never collides with `next dev`.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  // The dev badge sits over the phone tab bar and blocks taps in browser tests.
  devIndicators: false,
  outputFileTracingRoot: __dirname,
  turbopack: { root: __dirname },
  // The dev debug stream can break concurrent Server Action responses.
  // Keep full prefetched reads in this tab for at most the framework's minimum window.
  experimental: { reactDebugChannel: false, staleTimes: { dynamic: 0, static: 30 } },
  logging: {
    incomingRequests: { ignore: [/^\/register(?:\?|$)/, /^\/api\/records\/photos\//, /^\/api\/schedule\//, /^\/(booking|review)\//] },
    serverFunctions: false,
  },
};

export default config;
