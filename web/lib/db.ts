import postgres from "postgres";

let connection: ReturnType<typeof postgres> | undefined;

export function db() {
  const url = process.env.APP_DATABASE_URL;
  if (!url) throw new Error("APP_DATABASE_URL is required");
  return connection ??= postgres(url, {
    // Serverless instances each own their pool. Allow short pauses between actions without increasing the two-slot limit.
    max: process.env.VERCEL ? 2 : 5, prepare: false,
    idle_timeout: process.env.VERCEL ? 15 : 20, connect_timeout: 5,
    max_lifetime: () => 240 + Math.floor(Math.random() * 120),
    onnotice: () => {},
  });
}
