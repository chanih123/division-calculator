// What a backup contains, in the order a restore inserts it (parents before children).
// Shared by scripts/backup.mjs and scripts/restore.mjs.

export const TABLES = [
  "auth.users",
  "auth.identities",
  "public.profiles",
  "public.events",
  "public.event_organizers",
  "public.units",
  "public.unit_members",
  "public.expenses",
  "public.expense_participants",
  "public.transfers",
];

export const RECEIPTS_BUCKET = "receipts";

/** All the rows of a table as one JSON array. */
export function selectAllSql(table) {
  return `select coalesce(json_agg(t), '[]'::json) as rows from ${table} t`;
}

/** The columns that can be inserted (not generated ones, such as auth.users.confirmed_at). $1 schema, $2 table. */
export const INSERTABLE_COLUMNS_SQL = `
  select column_name from information_schema.columns
  where table_schema = $1 and table_name = $2 and is_generated = 'NEVER'
  order by ordinal_position`;

/** Inserts the rows given as a JSON array in $1. */
export function insertSql(table, columns) {
  const list = columns.map((c) => `"${c}"`).join(", ");
  return `insert into ${table} (${list}) select ${list} from json_populate_recordset(null::${table}, $1::json)`;
}

/**
 * Inserts a whole backup, in order, with triggers off (session_replication_role), inside
 * the caller's transaction. query(sql, params) returns { rows }.
 */
export async function insertBackup(query, tables, log = () => {}) {
  await query("set local session_replication_role = replica");
  for (const table of TABLES) {
    const rows = tables[table] ?? [];
    if (rows.length === 0) continue;
    const [schema, name] = table.split(".");
    const { rows: cols } = await query(INSERTABLE_COLUMNS_SQL, [schema, name]);
    await query(insertSql(table, cols.map((c) => c.column_name)), [JSON.stringify(rows)]);
    log(`${table}: ${rows.length}`);
  }
}

/** The required environment variables, or exits with a clear message. */
export function requireEnv(names) {
  const missing = names.filter((n) => !process.env[n]);
  if (missing.length) {
    console.error(`חסרים משתנים בקובץ .env.local: ${missing.join(", ")}`);
    console.error("ראי docs/backup.md");
    process.exit(1);
  }
}

/** Supabase requires encrypted connections; its certificate is signed by its own CA. */
export function pgConfig() {
  return { connectionString: process.env.SUPABASE_DB_URL, ssl: { rejectUnauthorized: false } };
}
