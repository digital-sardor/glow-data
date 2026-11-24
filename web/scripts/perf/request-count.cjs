// Optional NODE_OPTIONS preload for a local fast server. Count events from postgres.js itself.
// Only two markers reach disk. No SQL, results, parameters or request identities are recorded.
const { tracingChannel } = require("node:diagnostics_channel");
const { appendFileSync } = require("node:fs");
const file = process.env.PERF_QUERY_COUNTS;
if (file) {
  tracingChannel("postgres:transaction").start.subscribe(() => appendFileSync(file, "T"));
  tracingChannel("postgres:query").asyncEnd.subscribe(({ query }) => {
    if (/from glow\.sessions s\s+join glow\.accounts a/.test(query)) appendFileSync(file, "S");
  });
}
