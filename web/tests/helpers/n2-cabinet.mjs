// Только локальные временные кабинеты. Каждому вызову — свои учётные данные и соединение.
import assert from "node:assert/strict";
import { randomBytes, scrypt } from "node:crypto";
import { promisify } from "node:util";
import postgres from "postgres";
import { DeleteObjectCommand } from "@aws-sdk/client-s3";
import { cleanCabinet, credentials, query } from "../local.mjs";
import { localStorage } from "../../scripts/local-s3.mjs";

const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

export async function disposeTestCabinet(email) {
  assert.match(email, /^test-n2-[a-z0-9-]+-[0-9a-f-]{36}@example\.test$/);
  const id = query(`select cabinet_id from glow.accounts where email = '${email}'`);
  if (!id) return;
  assert.match(id, uuid);
  // Удаляем только объекты, привязанные к фото этого случайного кабинета.
  const keys = query(`select object_key from glow.photos where cabinet_id = '${id}'`).split("\n").filter(Boolean);
  if (keys.length) {
    const { storage, bucket } = localStorage();
    try {
      for (let i = 0; i < keys.length; i += 16) {
        await Promise.all(keys.slice(i, i + 16).map(Key => storage.send(new DeleteObjectCommand({ Bucket: bucket, Key }))));
      }
    } finally { storage.destroy(); }
  }
  cleanCabinet(email);
}

export async function withTestCabinet(label, work) {
  assert.match(label, /^[a-z0-9-]{1,32}$/);
  const url = new URL(process.env.APP_DATABASE_URL);
  assert.ok(["127.0.0.1", "localhost"].includes(url.hostname) && url.port === "54333" &&
    url.pathname === "/glow" && url.username === "glow_app", "Нужна локальная база приложения");
  const { email, password } = credentials("n2-" + label);
  const salt = randomBytes(16).toString("hex");
  const key = await promisify(scrypt)(password, salt, 64, { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 });
  const db = postgres(url.href, { max: 2, prepare: false, onnotice: () => {} });
  try {
    const id = await db.begin(async sql => {
      const [row] = await sql`insert into glow.cabinets default values returning id`;
      await sql`insert into glow.accounts (cabinet_id, email, password_hash)
        values (${row.id}, ${email}, ${salt + ":" + key.toString("hex")})`;
      await sql`select set_config('glow.cabinet_id', ${row.id}, true)`;
      await sql`insert into glow.profiles (owner_name) values ('Тестовый косметолог')`;
      return row.id;
    });
    const inCabinet = fn => db.begin(async sql => {
      await sql`select set_config('glow.cabinet_id', ${id}, true)`;
      return fn(sql);
    });
    return await work({ id, email, password, inCabinet });
  } finally {
    try { await db.end(); } finally { await disposeTestCabinet(email); }
  }
}
