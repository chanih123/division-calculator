// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { TABLES, insertBackup, selectAllSql } from "../../scripts/backup-tables.mjs";
import { createTestDb, type TestDb } from "./setup";

/**
 * The SQL of npm run backup / npm run restore (scripts/), on the real migrations:
 * a backup restored into an empty database gives back exactly the same rows.
 */

let source: TestDb;
let target: TestDb;

beforeAll(async () => {
  [source, target] = await Promise.all([createTestDb(), createTestDb()]);
}, 60_000);

afterAll(async () => {
  await Promise.all([source?.close(), target?.close()]);
});

async function dump(db: TestDb): Promise<Record<string, unknown[]>> {
  const tables: Record<string, unknown[]> = {};
  for (const table of TABLES) {
    const [{ rows }] = await db.admin<{ rows: unknown[] }>(selectAllSql(table));
    tables[table] = rows;
  }
  return tables;
}

describe("backup and restore", () => {
  it("restores every table exactly, without running the triggers again", async () => {
    const organizer = await source.createUser("מארגנת");
    const guest = await source.createUser("אורחת");
    await source.admin(
      "insert into auth.identities (user_id, identity_data) values ($1, '{\"email\":\"A@B.invalid\"}')",
      [organizer],
    );
    const [{ id: eventId }] = await source.as<{ id: string }>(
      organizer,
      "select public.create_event('טיול', 'byHeadcount', 'משפחה', 4) as id",
    );
    const [{ invite_token: token }] = await source.admin<{ invite_token: string }>(
      "select invite_token from public.events where id = $1",
      [eventId],
    );
    const [{ id: guestUnit }] = await source.as<{ id: string }>(
      guest,
      "select public.add_unit_via_invite($1, 'אורחים', 2) as id",
      [token],
    );
    await source.as(guest, "select public.save_expense(null, $1, 12345, $2, 'פיצה', null, $3, $4::jsonb)", [
      eventId,
      guestUnit,
      `${eventId}/pizza.jpg`,
      JSON.stringify([{ unit_id: guestUnit, headcount_override: null }]),
    ]);
    // Closing bumps settlement_version and sets closed_at: they must come back as they are.
    await source.as(organizer, "update public.events set status = 'closed' where id = $1", [eventId]);

    const before = await dump(source);
    expect(before["public.expenses"]).toHaveLength(1);
    expect(before["auth.identities"]).toHaveLength(1);

    await target.admin("begin");
    await insertBackup((sql, params) => target.admin(sql, params).then((rows) => ({ rows })), before);
    await target.admin("commit");

    expect(await dump(target)).toEqual(before);
  });
});
