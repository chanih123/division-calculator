// npm run backup
// Saves a copy of all the data to backups/<date-time>/: every table (including users and
// their encrypted passwords) in data.json, and the receipt photos in receipts/.
// Needs SUPABASE_DB_URL, NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY in .env.local.
// How to restore: docs/backup.md.

import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import pg from "pg";
import { RECEIPTS_BUCKET, TABLES, pgConfig, requireEnv, selectAllSql } from "./backup-tables.mjs";

requireEnv(["SUPABASE_DB_URL", "NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_SECRET_KEY"]);

const stamp = new Date().toISOString().slice(0, 16).replace("T", "_").replace(":", "-");
const dir = path.resolve("backups", stamp);

const db = new pg.Client(pgConfig());
await db.connect();

const tables = {};
try {
  // One read-only snapshot, so all the tables are from the same moment.
  await db.query("begin isolation level repeatable read read only");
  for (const table of TABLES) {
    const { rows } = await db.query(selectAllSql(table));
    tables[table] = rows[0].rows;
    console.log(`${table}: ${tables[table].length}`);
  }
  await db.query("commit");
} finally {
  await db.end();
}

const receipts = [...new Set(tables["public.expenses"].map((e) => e.receipt_path).filter(Boolean))];

await mkdir(dir, { recursive: true });
await writeFile(
  path.join(dir, "data.json"),
  JSON.stringify({ createdAt: new Date().toISOString(), source: process.env.NEXT_PUBLIC_SUPABASE_URL, tables, receipts }),
);

const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});
let saved = 0;
for (const receipt of receipts) {
  const { data, error } = await supabase.storage.from(RECEIPTS_BUCKET).download(receipt);
  if (error) {
    console.error(`לא הצלחתי להוריד תמונה: ${receipt} (${error.message})`);
    continue;
  }
  const file = path.join(dir, "receipts", ...receipt.split("/"));
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, Buffer.from(await data.arrayBuffer()));
  saved += 1;
}
console.log(`תמונות קבלות: ${saved} מתוך ${receipts.length}`);
console.log(`\nהגיבוי נשמר ב: ${dir}`);
console.log("יש בו מספרי טלפון וסיסמאות מוצפנות: לשמור במקום פרטי.");
