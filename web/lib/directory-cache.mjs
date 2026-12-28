import { createHash } from "node:crypto";

// One process, one deployment. Only small initial page responses, never
// bulk contacts. No raw session tokens or search terms in the keys.
const slot = Symbol.for("glow.directory.responses.v1");
const store = globalThis[slot] ??= { entries: new Map(), bytes: 0, pending: null };
const maxBytes = 32 * 1024 * 1024;
const ttl = 60000;
const hash = value => createHash("sha256").update(value).digest("hex");

export function directoryKeyForRequest(cookie, body) {
  if (!cookie || body.length > 1024 || process.env.GLOW_DISABLE_DIRECTORY_CACHE === "1") return null;
  const fields = cookie.split(";").map(s => s.trim()).filter(s => s.startsWith("glow_session="));
  if (fields.length !== 1) return null;
  const token = fields[0].slice("glow_session=".length);
  if (!/^[0-9a-f]{64}$/.test(token)) return null;
  const fingerprint = hash(token);
  return {fingerprint, id: fingerprint + hash(body)};
}

function drop(id) {
  const entry = store.entries.get(id);
  if (entry) {
    clearTimeout(entry.timer);
    store.entries.delete(id);
    store.bytes -= entry.size;
  }
}

export function rememberDirectory(key, ticket, body, check) {
  if (!key || !ticket) return;
  const size = Buffer.byteLength(body);
  if (size > 128 * 1024) return;
  drop(key.id);
  while (store.bytes + size > maxBytes || store.entries.size >= 4096) {
    drop(store.entries.keys().next().value);
  }
  const entry = {ticket, body, check, size, expires: Date.now() + ttl, timer: undefined};
  store.entries.set(key.id,entry);
  store.bytes += size;
  // An idle process must also release old personal data.
  entry.timer = setTimeout(() => {
    if (store.entries.get(key.id) === entry) drop(key.id);
  },ttl).unref();
}

// Allow at most one millisecond for other requests to join a validation.
// Every request still supplies its own digest and receives its own result.
function validate(fingerprint, check) {
  return new Promise((resolve, reject) => {
    if (!store.pending) {
      const batch = store.pending = [];
      setTimeout(async () => {
        if (store.pending === batch) store.pending = null;
        try {
          const tickets = await check(batch.map(row => row.fingerprint));
          if (tickets.length !== batch.length) throw Error("Incomplete directory check");
          batch.forEach((row,i) => row.resolve(tickets[i]));
        } catch (error) {
          batch.forEach(row => row.reject(error));
        }
      }, 1);
    }
    store.pending.push({fingerprint,resolve,reject});
    if (store.pending.length >= 64) store.pending = null;
  });
}

export async function cachedDirectory(key) {
  if (!key) return null;
  const entry = store.entries.get(key.id);
  if (!entry) return null;
  if (entry.expires <= Date.now()) { drop(key.id); return null; }
  const current = await validate(key.fingerprint,entry.check);
  if (current && current === entry.ticket) return entry.body;
  if (store.entries.get(key.id) === entry) drop(key.id);
  return null;
}
