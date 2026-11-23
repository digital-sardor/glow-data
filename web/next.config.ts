import type { NextConfig } from "next";

const config: NextConfig = {
  agentRules: false,
  // The dev badge sits over the phone tab bar and blocks taps in browser tests.
  devIndicators: false,
  outputFileTracingRoot: __dirname,
  turbopack: { root: __dirname },
  // The dev debug stream can break concurrent Server Action responses.
  experimental: { reactDebugChannel: false },
  logging: {
    incomingRequests: { ignore: [/^\/api\/records\/photos\//, /^\/api\/schedule\//, /^\/(booking|review)\//] },
    serverFunctions: false,
  },
};

export default config;
