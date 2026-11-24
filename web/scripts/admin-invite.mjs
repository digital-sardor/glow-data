import { randomBytes, createHash } from "node:crypto";
import { maintenance } from "./admin-local.mjs";

const address = (process.argv[2] ?? "owner@glow.example.test").trim().toLowerCase();
if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address) || address.length > 254) throw new Error("Укажите почту.");
const token = randomBytes(32).toString("hex");
const sql = maintenance();
try {
  await sql`select admin.issue_setup(${address},${createHash("sha256").update(token).digest("hex")})`;
  // The fragment never travels in the HTTP request, access log or Referer.
  console.log("Почта для входа: " + address + "\nСсылка на 30 минут: http://localhost:3000/admin/setup#" + token);
} finally { await sql.end(); }
