// Only when a directory read loses its connection. Never retry an HTTP
// status or a write. Spread a second reconnect over a wider interval.
export const directoryRetries = 2;
export function directoryRetryDelay(attempt = 0) {
  return attempt === 0
    ? 40 + Math.floor(Math.random() * 61)
    : 120 + Math.floor(Math.random() * 181);
}
