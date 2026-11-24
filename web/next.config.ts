import type { NextConfig } from "next";

const config: NextConfig = {
  agentRules: false,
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
