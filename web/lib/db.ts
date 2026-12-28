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

// A queued transaction must not delay the short validation reads for
// unrelated cabinets. One auto-idling connection on a standalone host.
// Serverless instances keep their existing two-slot cap.
let validation: ReturnType<typeof postgres> | undefined;
export function validationDb() {
  if (process.env.VERCEL) return db();
  const url=process.env.APP_DATABASE_URL;
  if (!url) throw new Error("APP_DATABASE_URL is required");
  return validation ??= postgres(url,{max:1,prepare:false,idle_timeout:15,connect_timeout:5,onnotice(){}});
}

let authConnection: ReturnType<typeof postgres> | undefined;

export function authDb() {
  const url=process.env.AUTH_DATABASE_URL;
  if(!url || url===process.env.APP_DATABASE_URL)throw new Error("Separate AUTH_DATABASE_URL is required");
  return authConnection ??= postgres(url,{ max:2,prepare:false,idle_timeout:10,connect_timeout:5,onnotice:()=>{} });
}
