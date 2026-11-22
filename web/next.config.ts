import type { NextConfig } from "next";

const config: NextConfig = {
  agentRules: false,
  outputFileTracingRoot: __dirname,
  turbopack: { root: __dirname },
  // The dev debug stream can break concurrent Server Action responses.
  experimental: { reactDebugChannel: false },
  logging: {
    incomingRequests: { ignore: [/^\/api\/records\/photos\//] },
    serverFunctions: false,
  },
};

export default config;
