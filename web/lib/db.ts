import postgres from "postgres";

let connection: ReturnType<typeof postgres> | undefined;

export function db() {
  const url = process.env.APP_DATABASE_URL;
  if (!url) throw new Error("APP_DATABASE_URL is required");
  return connection ??= postgres(url, {
    max: 5, prepare: false, idle_timeout: 20, connect_timeout: 5,
    onnotice: () => {},
  });
}
