// npm run restore -- backups/<date-time> --confirm
// Puts a backup from scripts/backup.mjs back into the Supabase project in .env.local.
// The project must already have every migration (npm run db:push) and no users or events.
// Everything goes in one transaction: either all of it is restored, or nothing.
// See docs/backup.md.

import { readFile } from "node:fs/promises";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import pg from "pg";
import { RECEIPTS_BUCKET, insertBackup, pgConfig, requireEnv } from "./backup-tables.mjs";

requireEnv(["SUPABASE_DB_URL", "NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_SECRET_KEY"]);

const args = process.argv.slice(2);
const dirArg = args.find((a) => !a.startsWith("--"));
if (!dirArg || !args.includes("--confirm")) {
  console.error("שימוש: npm run restore -- backups/<תיקיית הגיבוי> --confirm");
  process.exit(1);
}
const dir = path.resolve(dirArg);
const backup = JSON.parse(await readFile(path.join(dir, "data.json"), "utf8"));

console.log(`משחזרת את הגיבוי מ-${backup.createdAt}`);
console.log(`אל הפרויקט: ${process.env.NEXT_PUBLIC_SUPABASE_URL}`);

const db = new pg.Client(pgConfig());
await db.connect();
try {
  const { rows } = await db.query(
    "select (select count(*) from auth.users)::int as users, (select count(*) from public.events)::int as events",
  );
  if (rows[0].users > 0 || rows[0].events > 0) {
    console.error("הפרויקט לא ריק (יש בו משתמשים או אירועים). שחזור נעשה רק לפרויקט ריק.");
    process.exit(1);
  }

  await db.query("begin");
  // Triggers off for this transaction: the rows come back exactly as they were saved
  // (no new profiles from the sign-up trigger, no version bumps). Foreign keys are
  // triggers too, so the tables go in parent-first order.
  await insertBackup((sql, params) => db.query(sql, params), backup.tables, console.log);
  await db.query("commit");
} catch (error) {
  await db.query("rollback").catch(() => {});
  console.error("השחזור נכשל ולא נשמר כלום: " + error.message);
  process.exit(1);
} finally {
  await db.end();
}

const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});
let uploaded = 0;
for (const receipt of backup.receipts ?? []) {
  try {
    const body = await readFile(path.join(dir, "receipts", ...receipt.split("/")));
    const ext = path.extname(receipt).toLowerCase();
    const contentType = ext === ".png" ? "image/png" : ext === ".webp" ? "image/webp" : "image/jpeg";
    const { error } = await supabase.storage.from(RECEIPTS_BUCKET).upload(receipt, body, { contentType });
    if (error) throw error;
    uploaded += 1;
  } catch (error) {
    console.error(`לא הצלחתי להעלות תמונה: ${receipt} (${error.message})`);
  }
}
console.log(`תמונות קבלות: ${uploaded} מתוך ${(backup.receipts ?? []).length}`);
console.log("\nהשחזור הושלם. כולם נכנסים עם הסיסמה שהייתה להם.");
