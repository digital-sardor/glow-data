import type { NextConfig } from "next";

const photoOrigin = process.env.PHOTO_ENDPOINT ? new URL(process.env.PHOTO_ENDPOINT).origin : "";
const csp = [
  "default-src 'self'",
  "script-src 'self'" + (process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : ""),
  "style-src 'self'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  "connect-src 'self'" + (photoOrigin ? " " + photoOrigin : ""),
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const config: NextConfig = {
  agentRules: false,
  async headers() {
    return [{
      source: "/:path*",
      headers: [
        { key: "X-Frame-Options", value: "DENY" },
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=()" },
        // Next's bootstrap and the app's per-element chart values still need inline execution.
        { key: "Content-Security-Policy-Report-Only", value: csp },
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
  experimental: { reactDebugChannel: false },
  logging: {
    incomingRequests: { ignore: [/^\/register(?:\?|$)/, /^\/api\/records\/photos\//, /^\/api\/schedule\//, /^\/(booking|review)\//] },
    serverFunctions: false,
  },
};

export default config;
