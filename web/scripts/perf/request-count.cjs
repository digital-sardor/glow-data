// Optional NODE_OPTIONS preload for a local fast server. Only count transactions and session lookups.
const { channel } = require("node:diagnostics_channel");
const { appendFileSync } = require("node:fs");
const file = process.env.PERF_QUERY_COUNTS;
if (file) {
  for (const [event, marker] of [["transaction", "T"], ["session-lookup", "S"]]) {
    channel("glow.cabinet." + event).subscribe(() => appendFileSync(file, marker));
  }
}
