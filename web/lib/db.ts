import postgres from "postgres";

let connection: ReturnType<typeof postgres> | undefined;

export function db() {
  const url = process.env.APP_DATABASE_URL;
  if (!url) throw new Error("APP_DATABASE_URL is required");
  return connection ??= postgres(url, {
    // Serverless instances each own their pool. Release idle slots quickly after a gallery burst.
    max: process.env.VERCEL ? 2 : 5, prepare: false,
    idle_timeout: process.env.VERCEL ? 5 : 20, connect_timeout: 5,
    onnotice: () => {},
  });
}
