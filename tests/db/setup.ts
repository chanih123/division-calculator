import { PGlite } from "@electric-sql/pglite";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

/**
 * The few parts of Supabase that the migrations depend on, so they can run in
 * an in-memory Postgres (PGlite) without Docker. auth.uid() reads the user id
 * from request.jwt.claims, as it does in Supabase.
 */
const SUPABASE_STUB = `
  create role anon nologin;
  create role authenticated nologin;
  grant usage on schema public to anon, authenticated;

  create schema auth;
  grant usage on schema auth to anon, authenticated;
  create table auth.users (
    id uuid primary key,
    email text,
    raw_user_meta_data jsonb not null default '{}'::jsonb
  );
  create function auth.uid() returns uuid language sql stable as $$
    select nullif(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub', '')::uuid
  $$;

  create schema storage;
  grant usage on schema storage to authenticated;
  create table storage.buckets (
    id text primary key,
    name text not null,
    public boolean not null default false,
    file_size_limit bigint,
    allowed_mime_types text[]
  );
  create table storage.objects (
    id uuid primary key default gen_random_uuid(),
    bucket_id text references storage.buckets (id),
    name text not null,
    owner_id text default (auth.uid())::text
  );
  alter table storage.objects enable row level security;
  grant select, insert, delete on storage.objects to authenticated;
`;

const MIGRATIONS_DIR = path.resolve(process.cwd(), "supabase", "migrations");

export type Row = Record<string, unknown>;

export class TestDb {
  private phoneCounter = 0;

  constructor(private readonly db: PGlite) {}

  /** Runs SQL as the database owner (no RLS), like the Supabase SQL Editor. */
  async admin<T extends Row = Row>(sql: string, params: unknown[] = []): Promise<T[]> {
    return (await this.db.query<T>(sql, params)).rows;
  }

  /** Creates a signed-up user (the trigger creates the profile) and returns its id. */
  async createUser(displayName: string): Promise<string> {
    const id = crypto.randomUUID();
    this.phoneCounter += 1;
    const phone = `05${String(this.phoneCounter).padStart(8, "0")}`;
    await this.admin(
      "insert into auth.users (id, raw_user_meta_data) values ($1, $2)",
      [id, JSON.stringify({ display_name: displayName, phone })],
    );
    return id;
  }

  /**
   * Runs SQL as a signed-in user, through RLS, the way requests from the
   * browser run in Supabase (role "authenticated" + the user's id).
   */
  async as<T extends Row = Row>(
    userId: string,
    sql: string,
    params: unknown[] = [],
  ): Promise<T[]> {
    await this.db.query("select set_config('request.jwt.claims', $1, false)", [
      JSON.stringify({ sub: userId, role: "authenticated" }),
    ]);
    await this.db.exec("set role authenticated");
    try {
      return (await this.db.query<T>(sql, params)).rows;
    } finally {
      await this.db.exec("reset role");
      await this.db.query("select set_config('request.jwt.claims', '', false)");
    }
  }

  /** Runs a multi-statement SQL script as the owner and returns the last result's rows. */
  async script<T extends Row = Row>(sql: string): Promise<T[]> {
    const results = await this.db.exec(sql);
    return (results.at(-1)?.rows ?? []) as T[];
  }

  async close(): Promise<void> {
    await this.db.close();
  }
}

/** A fresh in-memory database with every migration in supabase/migrations applied. */
export async function createTestDb(): Promise<TestDb> {
  const db = new PGlite();
  await db.exec(SUPABASE_STUB);
  const files = readdirSync(MIGRATIONS_DIR)
    .filter((file) => file.endsWith(".sql"))
    .sort();
  for (const file of files) {
    try {
      await db.exec(readFileSync(path.join(MIGRATIONS_DIR, file), "utf8"));
    } catch (error) {
      throw new Error(`Migration ${file} failed: ${(error as Error).message}`);
    }
  }
  return new TestDb(db);
}
