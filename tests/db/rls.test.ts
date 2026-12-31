// @vitest-environment node
import { readFileSync } from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb, internalEmail, type TestDb } from "./setup";

/**
 * Proves the Row Level Security rules from docs/spec.md ("תפקידים והרשאות")
 * against the real migrations, in an in-memory Postgres (no Docker).
 */

let db: TestDb;

beforeAll(async () => {
  db = await createTestDb();
}, 60_000);

afterAll(async () => {
  await db?.close();
});

const DENIED = /row-level security|permission denied/;

interface Scenario {
  eventId: string;
  token: string;
  organizer: string;
  alice: string;
  bob: string;
  outsider: string;
  organizerUnit: string;
  aliceUnit: string;
  bobUnit: string;
}

/**
 * An open event: the organizer created it with their own unit, Alice and Bob
 * each added a unit through the invite link, and an outsider is not part of it.
 */
async function setupEvent(): Promise<Scenario> {
  const organizer = await db.createUser("מארגנת");
  const alice = await db.createUser("אליס");
  const bob = await db.createUser("בוב");
  const outsider = await db.createUser("זר");

  const [{ id: eventId }] = await db.as<{ id: string }>(
    organizer,
    "select public.create_event($1, 'byHeadcount', $2, $3) as id",
    ["סופ\"ש בצפון", "משפחת מארגנת", 4],
  );
  const [{ invite_token: token }] = await db.admin<{ invite_token: string }>(
    "select invite_token from public.events where id = $1",
    [eventId],
  );
  const [{ id: organizerUnit }] = await db.admin<{ id: string }>(
    "select id from public.units where event_id = $1",
    [eventId],
  );
  const [{ id: aliceUnit }] = await db.as<{ id: string }>(
    alice,
    "select public.add_unit_via_invite($1, $2, $3) as id",
    [token, "משפחת אליס", 3],
  );
  const [{ id: bobUnit }] = await db.as<{ id: string }>(
    bob,
    "select public.add_unit_via_invite($1, $2, $3) as id",
    [token, "משפחת בוב", 3],
  );

  return { eventId, token, organizer, alice, bob, outsider, organizerUnit, aliceUnit, bobUnit };
}

/** Adds an expense as the given user, shared by the given units. Returns its id. */
async function addExpense(
  userId: string,
  eventId: string,
  paidBy: string,
  amount: number,
  unitIds: string[],
): Promise<string> {
  const [{ id }] = await db.as<{ id: string }>(
    userId,
    `insert into public.expenses (event_id, amount, paid_by_unit_id)
     values ($1, $2, $3) returning id`,
    [eventId, amount, paidBy],
  );
  for (const unitId of unitIds) {
    await db.as(
      userId,
      `insert into public.expense_participants (expense_id, unit_id, event_id)
       values ($1, $2, $3)`,
      [id, unitId, eventId],
    );
  }
  return id;
}

async function setStatus(s: Scenario, status: "open" | "closed"): Promise<void> {
  await db.as(s.organizer, "update public.events set status = $1 where id = $2", [
    status,
    s.eventId,
  ]);
}

describe("visibility", () => {
  it("an outsider sees nothing of the event", async () => {
    const s = await setupEvent();
    await addExpense(s.alice, s.eventId, s.aliceUnit, 10_000, [s.aliceUnit, s.bobUnit]);

    for (const table of [
      "events",
      "units",
      "unit_members",
      "event_organizers",
      "expenses",
      "expense_participants",
      "transfers",
    ]) {
      // "events" is read by column: the invite token column is not readable by anyone.
      const column = table === "events" ? "id" : "event_id";
      const columns = table === "events" ? "id, name, status" : "*";
      const rows = await db.as(s.outsider, `select ${columns} from public.${table} where ${column} = $1`, [
        s.eventId,
      ]);
      expect(rows, table).toHaveLength(0);
    }
  });

  it("a participant sees all expenses and all units of the event", async () => {
    const s = await setupEvent();
    await addExpense(s.alice, s.eventId, s.aliceUnit, 10_000, [s.aliceUnit, s.bobUnit]);
    await addExpense(s.organizer, s.eventId, s.organizerUnit, 5_000, [s.organizerUnit]);

    const expenses = await db.as(s.bob, "select id from public.expenses where event_id = $1", [
      s.eventId,
    ]);
    const units = await db.as(s.bob, "select id from public.units where event_id = $1", [
      s.eventId,
    ]);
    expect(expenses).toHaveLength(2);
    expect(units).toHaveLength(3);
  });

  it("profiles are visible only to people who share an event", async () => {
    const s = await setupEvent();
    const seenByBob = await db.as(s.bob, "select id from public.profiles where id = $1", [s.alice]);
    const seenByOutsider = await db.as(s.outsider, "select id from public.profiles where id = $1", [
      s.alice,
    ]);
    expect(seenByBob).toHaveLength(1);
    expect(seenByOutsider).toHaveLength(0);
  });

  it("someone who is not signed in cannot read anything", async () => {
    await setupEvent();
    await db.admin("set role anon");
    try {
      await expect(db.admin("select * from public.events")).rejects.toThrow(DENIED);
    } finally {
      await db.admin("reset role");
    }
  });
});

describe("expenses", () => {
  it("a user cannot edit or delete an expense someone else entered", async () => {
    const s = await setupEvent();
    const expenseId = await addExpense(s.alice, s.eventId, s.aliceUnit, 10_000, [s.aliceUnit]);

    const updated = await db.as(
      s.bob,
      "update public.expenses set amount = 1 where id = $1 returning id",
      [expenseId],
    );
    const deleted = await db.as(s.bob, "delete from public.expenses where id = $1 returning id", [
      expenseId,
    ]);
    const participantsChanged = await db.as(
      s.bob,
      "delete from public.expense_participants where expense_id = $1 returning unit_id",
      [expenseId],
    );

    expect(updated).toHaveLength(0);
    expect(deleted).toHaveLength(0);
    expect(participantsChanged).toHaveLength(0);
    const [{ amount }] = await db.admin<{ amount: number }>(
      "select amount from public.expenses where id = $1",
      [expenseId],
    );
    expect(amount).toBe(10_000);
  });

  it("the user who entered an expense can edit and delete it", async () => {
    const s = await setupEvent();
    const expenseId = await addExpense(s.alice, s.eventId, s.aliceUnit, 10_000, [s.aliceUnit]);

    const updated = await db.as(
      s.alice,
      "update public.expenses set amount = 12000 where id = $1 returning amount",
      [expenseId],
    );
    expect(updated).toEqual([{ amount: 12000 }]);
    const deleted = await db.as(
      s.alice,
      "delete from public.expenses where id = $1 returning id",
      [expenseId],
    );
    expect(deleted).toHaveLength(1);
  });

  it("an organizer can edit and delete any expense", async () => {
    const s = await setupEvent();
    const expenseId = await addExpense(s.alice, s.eventId, s.aliceUnit, 10_000, [s.aliceUnit]);

    const updated = await db.as(
      s.organizer,
      "update public.expenses set description = 'תוקן' where id = $1 returning id",
      [expenseId],
    );
    expect(updated).toHaveLength(1);
    const deleted = await db.as(
      s.organizer,
      "delete from public.expenses where id = $1 returning id",
      [expenseId],
    );
    expect(deleted).toHaveLength(1);
  });

  it("the expense day defaults to today in Israel, and only the author or an organizer changes it", async () => {
    const s = await setupEvent();
    const expenseId = await addExpense(s.alice, s.eventId, s.aliceUnit, 10_000, [s.aliceUnit]);
    const [{ expense_date, today }] = await db.admin<{ expense_date: string; today: string }>(
      `select expense_date::text, ((now() at time zone 'Asia/Jerusalem')::date)::text as today
       from public.expenses where id = $1`,
      [expenseId],
    );
    expect(expense_date).toBe(today);

    const byBob = await db.as(
      s.bob,
      "update public.expenses set expense_date = '2026-12-04' where id = $1 returning id",
      [expenseId],
    );
    expect(byBob).toHaveLength(0);
    const byAlice = await db.as<{ expense_date: string }>(
      s.alice,
      "update public.expenses set expense_date = '2026-12-04' where id = $1 returning expense_date::text",
      [expenseId],
    );
    expect(byAlice).toEqual([{ expense_date: "2026-12-04" }]);
  });

  it("an expense can be entered on behalf of another unit, but not as another user", async () => {
    const s = await setupEvent();
    const onBehalf = await addExpense(s.alice, s.eventId, s.bobUnit, 3_000, [s.bobUnit]);
    expect(onBehalf).toBeTruthy();

    await expect(
      db.as(
        s.alice,
        "insert into public.expenses (event_id, amount, paid_by_unit_id, created_by) values ($1, 100, $2, $3)",
        [s.eventId, s.aliceUnit, s.bob],
      ),
    ).rejects.toThrow(DENIED);
  });

  it("the author of an expense cannot be changed", async () => {
    const s = await setupEvent();
    const expenseId = await addExpense(s.alice, s.eventId, s.aliceUnit, 10_000, [s.aliceUnit]);
    await expect(
      db.as(s.alice, "update public.expenses set created_by = $1 where id = $2", [
        s.bob,
        expenseId,
      ]),
    ).rejects.toThrow(DENIED);
  });

  it("an outsider cannot add an expense to the event", async () => {
    const s = await setupEvent();
    await expect(
      db.as(
        s.outsider,
        "insert into public.expenses (event_id, amount, paid_by_unit_id) values ($1, 100, $2)",
        [s.eventId, s.aliceUnit],
      ),
    ).rejects.toThrow(DENIED);
  });

  it("an expense cannot be paid by a unit from another event", async () => {
    const s = await setupEvent();
    const other = await setupEvent();
    await expect(
      db.as(
        s.alice,
        "insert into public.expenses (event_id, amount, paid_by_unit_id) values ($1, 100, $2)",
        [s.eventId, other.aliceUnit],
      ),
    ).rejects.toThrow(/foreign key/);
  });

  it("in a closed event nobody can add, edit or delete expenses, not even an organizer", async () => {
    const s = await setupEvent();
    const expenseId = await addExpense(s.alice, s.eventId, s.aliceUnit, 10_000, [s.aliceUnit]);
    await setStatus(s, "closed");

    for (const user of [s.alice, s.organizer]) {
      await expect(
        db.as(
          user,
          "insert into public.expenses (event_id, amount, paid_by_unit_id) values ($1, 100, $2)",
          [s.eventId, s.aliceUnit],
        ),
      ).rejects.toThrow(DENIED);
      const updated = await db.as(
        user,
        "update public.expenses set amount = 1 where id = $1 returning id",
        [expenseId],
      );
      const deleted = await db.as(
        user,
        "delete from public.expenses where id = $1 returning id",
        [expenseId],
      );
      expect(updated).toHaveLength(0);
      expect(deleted).toHaveLength(0);
    }
  });

  it("in a completed event nobody can add expenses", async () => {
    const s = await setupEvent();
    await setStatus(s, "closed");
    await db.as(s.bob, "select public.complete_event($1)", [s.eventId]);
    await expect(
      db.as(
        s.organizer,
        "insert into public.expenses (event_id, amount, paid_by_unit_id) values ($1, 100, $2)",
        [s.eventId, s.aliceUnit],
      ),
    ).rejects.toThrow(DENIED);
  });

  it("a unit that has expenses cannot be deleted", async () => {
    const s = await setupEvent();
    await addExpense(s.alice, s.eventId, s.organizerUnit, 10_000, [s.organizerUnit, s.bobUnit]);
    // With users connected the new "no users" rule answers first; remove them to reach the expense rule.
    await db.admin("delete from public.unit_members where unit_id = $1", [s.bobUnit]);
    await expect(
      db.as(s.organizer, "delete from public.units where id = $1", [s.bobUnit]),
    ).rejects.toThrow(/foreign key/);
  });
});

describe("headcount", () => {
  it("a user changes the headcount of their own unit only", async () => {
    const s = await setupEvent();
    const own = await db.as(
      s.alice,
      "update public.units set headcount = 5 where id = $1 returning headcount",
      [s.aliceUnit],
    );
    const other = await db.as(
      s.alice,
      "update public.units set headcount = 1 where id = $1 returning headcount",
      [s.bobUnit],
    );
    expect(own).toEqual([{ headcount: 5 }]);
    expect(other).toHaveLength(0);
  });

  it("an organizer changes the headcount of any unit", async () => {
    const s = await setupEvent();
    const rows = await db.as(
      s.organizer,
      "update public.units set headcount = 2 where id = $1 returning headcount",
      [s.bobUnit],
    );
    expect(rows).toEqual([{ headcount: 2 }]);
  });

  it("headcount and name are locked after closing, payment phone is not", async () => {
    const s = await setupEvent();
    await setStatus(s, "closed");
    for (const user of [s.alice, s.organizer]) {
      await expect(
        db.as(user, "update public.units set headcount = 1 where id = $1", [s.aliceUnit]),
      ).rejects.toThrow(/only while the event is open/);
    }
    const rows = await db.as(
      s.alice,
      "update public.units set payment_phone = '0529999999' where id = $1 returning payment_phone",
      [s.aliceUnit],
    );
    expect(rows).toEqual([{ payment_phone: "0529999999" }]);
  });

  it("a per-expense headcount cannot exceed the unit headcount, and drops with it", async () => {
    const s = await setupEvent(); // Alice's unit has 3
    const expenseId = await addExpense(s.alice, s.eventId, s.aliceUnit, 16_000, []);
    await expect(
      db.as(
        s.alice,
        `insert into public.expense_participants (expense_id, unit_id, event_id, headcount_override)
         values ($1, $2, $3, 4)`,
        [expenseId, s.aliceUnit, s.eventId],
      ),
    ).rejects.toThrow(/exceeds the unit headcount/);

    await db.as(
      s.alice,
      `insert into public.expense_participants (expense_id, unit_id, event_id, headcount_override)
       values ($1, $2, $3, 3)`,
      [expenseId, s.aliceUnit, s.eventId],
    );
    await db.as(s.alice, "update public.units set headcount = 2 where id = $1", [s.aliceUnit]);
    const [{ headcount_override }] = await db.admin<{ headcount_override: number }>(
      "select headcount_override from public.expense_participants where expense_id = $1",
      [expenseId],
    );
    expect(headcount_override).toBe(2);
  });
});

describe("organizer-only actions", () => {
  it("a regular user cannot change the split method, close, or reopen", async () => {
    const s = await setupEvent();
    const changed = await db.as(
      s.alice,
      "update public.events set split_method = 'equalPerUnit' where id = $1 returning id",
      [s.eventId],
    );
    const closed = await db.as(
      s.alice,
      "update public.events set status = 'closed' where id = $1 returning id",
      [s.eventId],
    );
    expect(changed).toHaveLength(0);
    expect(closed).toHaveLength(0);

    await setStatus(s, "closed");
    const reopened = await db.as(
      s.alice,
      "update public.events set status = 'open' where id = $1 returning id",
      [s.eventId],
    );
    expect(reopened).toHaveLength(0);
  });

  it("an organizer changes the split method only while open, closes and reopens", async () => {
    const s = await setupEvent();
    const changed = await db.as(
      s.organizer,
      "update public.events set split_method = 'equalPerUnit' where id = $1 returning split_method",
      [s.eventId],
    );
    expect(changed).toEqual([{ split_method: "equalPerUnit" }]);

    await setStatus(s, "closed");
    await expect(
      db.as(s.organizer, "update public.events set split_method = 'byHeadcount' where id = $1", [
        s.eventId,
      ]),
    ).rejects.toThrow(/only while the event is open/);

    await setStatus(s, "open");
    const [{ status }] = await db.admin<{ status: string }>(
      "select status from public.events where id = $1",
      [s.eventId],
    );
    expect(status).toBe("open");
  });

  it("only an organizer appoints organizers, and only from the participants", async () => {
    const s = await setupEvent();
    await expect(
      db.as(s.alice, "insert into public.event_organizers (event_id, user_id) values ($1, $2)", [
        s.eventId,
        s.alice,
      ]),
    ).rejects.toThrow(DENIED);
    await expect(
      db.as(
        s.organizer,
        "insert into public.event_organizers (event_id, user_id) values ($1, $2)",
        [s.eventId, s.outsider],
      ),
    ).rejects.toThrow(DENIED);

    await db.as(s.organizer, "insert into public.event_organizers (event_id, user_id) values ($1, $2)", [
      s.eventId,
      s.alice,
    ]);
    const asOrganizer = await db.as(
      s.alice,
      "update public.events set status = 'closed' where id = $1 returning id",
      [s.eventId],
    );
    expect(asOrganizer).toHaveLength(1);
  });

  it("the role can be handed over, but the last organizer cannot leave", async () => {
    const s = await setupEvent();
    await expect(
      db.as(s.organizer, "delete from public.event_organizers where event_id = $1 and user_id = $2", [
        s.eventId,
        s.organizer,
      ]),
    ).rejects.toThrow(/at least one organizer/);

    await db.as(s.organizer, "insert into public.event_organizers (event_id, user_id) values ($1, $2)", [
      s.eventId,
      s.bob,
    ]);
    const removed = await db.as(
      s.organizer,
      "delete from public.event_organizers where event_id = $1 and user_id = $2 returning user_id",
      [s.eventId, s.organizer],
    );
    expect(removed).toHaveLength(1);
  });

  it("only an organizer adds or deletes units directly", async () => {
    const s = await setupEvent();
    await expect(
      db.as(s.alice, "insert into public.units (event_id, name, headcount) values ($1, 'חדשה', 2)", [
        s.eventId,
      ]),
    ).rejects.toThrow(DENIED);
    const added = await db.as<{ id: string }>(
      s.organizer,
      "insert into public.units (event_id, name, headcount) values ($1, 'חדשה', 2) returning id",
      [s.eventId],
    );
    expect(added).toHaveLength(1);
    const deletedByUser = await db.as(
      s.alice,
      "delete from public.units where id = $1 returning id",
      [added[0].id],
    );
    expect(deletedByUser).toHaveLength(0);
  });
});

describe("invite link", () => {
  it("with the right token, an outsider sees only the event name and units", async () => {
    const s = await setupEvent();
    const [{ invite }] = await db.as<{ invite: Record<string, unknown> }>(
      s.outsider,
      "select public.get_invite($1) as invite",
      [s.token],
    );
    expect(invite.name).toBe("סופ\"ש בצפון");
    expect(invite.status).toBe("open");
    expect(invite.my_unit_id).toBeNull();
    expect(invite.units).toHaveLength(3);
    expect(Object.keys(invite).sort()).toEqual(["event_id", "my_unit_id", "name", "status", "units"]);
  });

  it("a wrong token shows nothing", async () => {
    const s = await setupEvent();
    const [{ invite }] = await db.as(s.outsider, "select public.get_invite($1) as invite", [
      crypto.randomUUID(),
    ]);
    expect(invite).toBeNull();
  });

  it("\"this is me\" joins an existing unit, after which the event is visible", async () => {
    const s = await setupEvent();
    await db.as(s.outsider, "select public.join_unit($1, $2)", [s.token, s.bobUnit]);
    const events = await db.as(s.outsider, "select id from public.events where id = $1", [
      s.eventId,
    ]);
    expect(events).toHaveLength(1);
    await expect(
      db.as(s.outsider, "select public.join_unit($1, $2)", [s.token, s.aliceUnit]),
    ).rejects.toThrow(/another unit/);
  });

  it("\"this is me\" works in a closed event, \"add\" does not", async () => {
    const s = await setupEvent();
    await setStatus(s, "closed");
    await db.as(s.outsider, "select public.join_unit($1, $2)", [s.token, s.bobUnit]);

    const late = await db.createUser("מאחר");
    await expect(
      db.as(late, "select public.add_unit_via_invite($1, 'משפחה חדשה', 2)", [s.token]),
    ).rejects.toThrow(/only while the event is open/);
  });

  it("the first member's phone becomes the unit's payment phone", async () => {
    const s = await setupEvent();
    const [row] = await db.admin<{ payment_phone: string; phone: string }>(
      `select u.payment_phone, p.phone from public.units u, public.profiles p
       where u.id = $1 and p.id = $2`,
      [s.aliceUnit, s.alice],
    );
    expect(row.payment_phone).toBe(row.phone);
  });

  it("joining a unit is not possible without the invite functions", async () => {
    const s = await setupEvent();
    await expect(
      db.as(s.outsider, "insert into public.unit_members (unit_id, event_id, user_id) values ($1, $2, $3)", [
        s.bobUnit,
        s.eventId,
        s.outsider,
      ]),
    ).rejects.toThrow(DENIED);
  });

  it("only an organizer replaces the link, and the old one stops working", async () => {
    const s = await setupEvent();
    await expect(
      db.as(s.alice, "select public.rotate_invite_token($1)", [s.eventId]),
    ).rejects.toThrow(/only organizers/);

    await db.as(s.organizer, "select public.rotate_invite_token($1)", [s.eventId]);
    const [{ invite }] = await db.as(s.outsider, "select public.get_invite($1) as invite", [s.token]);
    expect(invite).toBeNull();
  });
});

describe("stage 5: units and invite link", () => {
  it("a unit with connected users cannot be deleted, an empty one can", async () => {
    const s = await setupEvent();
    await expect(
      db.as(s.organizer, "delete from public.units where id = $1", [s.aliceUnit]),
    ).rejects.toThrow(/connected users/);
    const members = await db.admin("select 1 from public.unit_members where unit_id = $1", [s.aliceUnit]);
    expect(members).toHaveLength(1);

    const [{ id }] = await db.as<{ id: string }>(
      s.organizer,
      "insert into public.units (event_id, name, headcount) values ($1, 'ריקה', 2) returning id",
      [s.eventId],
    );
    const removed = await db.as(s.organizer, "delete from public.units where id = $1 returning id", [id]);
    expect(removed).toHaveLength(1);
  });

  it("deleting a whole event still works when its units have users", async () => {
    const s = await setupEvent();
    await db.admin("delete from public.events where id = $1", [s.eventId]);
    expect(await db.admin("select 1 from public.units where event_id = $1", [s.eventId])).toHaveLength(0);
  });

  it("a unit with an expense cannot be deleted even without users", async () => {
    const s = await setupEvent();
    const [{ id }] = await db.as<{ id: string }>(
      s.organizer,
      "insert into public.units (event_id, name, headcount) values ($1, 'משלמת', 2) returning id",
      [s.eventId],
    );
    await addExpense(s.organizer, s.eventId, id, 1000, [id]);
    await expect(db.as(s.organizer, "delete from public.units where id = $1", [id])).rejects.toThrow();
  });

  it("an organizer adds a unit with a manual payment phone", async () => {
    const s = await setupEvent();
    const [{ id }] = await db.as<{ id: string }>(
      s.organizer,
      "insert into public.units (event_id, name, headcount) values ($1, 'ללא משתמשים', 2) returning id",
      [s.eventId],
    );
    const changed = await db.as(
      s.organizer,
      "update public.units set payment_phone = '0501234567' where id = $1 returning id",
      [id],
    );
    expect(changed).toHaveLength(1);
    const other = await db.as(s.bob, "update public.units set payment_phone = '0509999999' where id = $1 returning id", [id]);
    expect(other).toHaveLength(0);
  });

  it("only participants can read the invite link", async () => {
    const s = await setupEvent();
    await expect(
      db.as(s.alice, "select invite_token from public.events where id = $1", [s.eventId]),
    ).rejects.toThrow(DENIED);
    await expect(db.as(s.outsider, "select public.get_invite_token($1)", [s.eventId])).rejects.toThrow(
      /only participants/,
    );
    for (const user of [s.alice, s.organizer]) {
      const [{ t }] = await db.as<{ t: string }>(user, "select public.get_invite_token($1) as t", [s.eventId]);
      expect(t).toBe(s.token);
    }
    // The other columns stay readable.
    const events = await db.as(s.alice, "select id, name, status from public.events where id = $1", [s.eventId]);
    expect(events).toHaveLength(1);
  });

  it("\"this is me\" works only while connected users are fewer than the headcount", async () => {
    const s = await setupEvent();
    // Alice's unit has 3 persons and 1 connected user: room for two more.
    const second = await db.createUser("שני");
    const third = await db.createUser("שלישי");
    const fourth = await db.createUser("רביעי");
    await db.as(second, "select public.join_unit($1, $2)", [s.token, s.aliceUnit]);
    await db.as(third, "select public.join_unit($1, $2)", [s.token, s.aliceUnit]);
    await expect(db.as(fourth, "select public.join_unit($1, $2)", [s.token, s.aliceUnit])).rejects.toThrow(
      /unit is full/,
    );
    // Joining the same unit again by someone already in it is still fine.
    await db.as(second, "select public.join_unit($1, $2)", [s.token, s.aliceUnit]);
    // A larger headcount opens a place again.
    await db.as(s.alice, "update public.units set headcount = 4 where id = $1", [s.aliceUnit]);
    await db.as(fourth, "select public.join_unit($1, $2)", [s.token, s.aliceUnit]);
  });

  it("a single-person unit with a connected user is full", async () => {
    const s = await setupEvent();
    await db.as(s.bob, "update public.units set headcount = 1 where id = $1", [s.bobUnit]);
    await expect(db.as(s.outsider, "select public.join_unit($1, $2)", [s.token, s.bobUnit])).rejects.toThrow(
      /unit is full/,
    );
  });

  it("the invite page tells how many users are connected to each unit", async () => {
    const s = await setupEvent();
    const [{ invite }] = await db.as<{ invite: { units: { id: string; member_count: number }[] } }>(
      s.outsider,
      "select public.get_invite($1) as invite",
      [s.token],
    );
    expect(invite.units.map((u) => u.member_count)).toEqual([1, 1, 1]);
  });

  it("a user leaves their own unit, and loses access to the event", async () => {
    const s = await setupEvent();
    const left = await db.as(s.alice, "delete from public.unit_members where user_id = $1 returning user_id", [s.alice]);
    expect(left).toHaveLength(1);
    expect(await db.as(s.alice, "select id from public.events where id = $1", [s.eventId])).toHaveLength(0);
    // The unit stays, and can be joined again.
    await db.as(s.alice, "select public.join_unit($1, $2)", [s.token, s.aliceUnit]);
  });

  it("a user cannot remove another user from their unit; an organizer can", async () => {
    const s = await setupEvent();
    const byUser = await db.as(s.alice, "delete from public.unit_members where user_id = $1 returning user_id", [s.bob]);
    expect(byUser).toHaveLength(0);
    const byOrganizer = await db.as(s.organizer, "delete from public.unit_members where user_id = $1 returning user_id", [s.bob]);
    expect(byOrganizer).toHaveLength(1);
  });

  it("the payment phone is editable by unit members and organizers, also in a closed event", async () => {
    const s = await setupEvent();
    await setStatus(s, "closed");
    const own = await db.as(s.alice, "update public.units set payment_phone = '0521111111' where id = $1 returning id", [s.aliceUnit]);
    expect(own).toHaveLength(1);
    const byOrganizer = await db.as(s.organizer, "update public.units set payment_phone = '0522222222' where id = $1 returning id", [s.aliceUnit]);
    expect(byOrganizer).toHaveLength(1);
    const other = await db.as(s.bob, "update public.units set payment_phone = '0523333333' where id = $1 returning id", [s.aliceUnit]);
    expect(other).toHaveLength(0);
    await expect(
      db.as(s.alice, "update public.units set headcount = 1 where id = $1", [s.aliceUnit]),
    ).rejects.toThrow(/only while the event is open/);
  });
});

describe("transfers (\"I paid\", stage 7)", () => {
  async function closedWithTransferInput(): Promise<Scenario> {
    const s = await setupEvent();
    await setStatus(s, "closed");
    return s;
  }

  async function version(s: Scenario): Promise<number> {
    const [{ settlement_version }] = await db.admin<{ settlement_version: number }>(
      "select settlement_version from public.events where id = $1",
      [s.eventId],
    );
    return settlement_version;
  }

  async function status(s: Scenario): Promise<string> {
    const [row] = await db.admin<{ status: string }>("select status from public.events where id = $1", [s.eventId]);
    return row.status;
  }

  /** Marks through mark_transfer() with the event's current version. Returns the transfer id. */
  async function mark(userId: string, s: Scenario, from: string, to: string, amount = 5000): Promise<string> {
    const v = await version(s);
    const [{ id }] = await db.as<{ id: string }>(
      userId,
      "select public.mark_transfer($1, $2, $3, $4, $5) as id",
      [s.eventId, from, to, amount, v],
    );
    return id;
  }

  const UNMARK = "select public.unmark_transfer($1)";

  it("cannot be marked while the event is open", async () => {
    const s = await setupEvent();
    await expect(mark(s.alice, s, s.aliceUnit, s.bobUnit)).rejects.toThrow(/only while the event is closed/);
  });

  it("closing stamps closed_at and bumps the version", async () => {
    const s = await setupEvent();
    const before = await version(s);
    await setStatus(s, "closed");
    const [row] = await db.as<{ closed_at: string | null; settlement_version: number }>(
      s.bob,
      "select closed_at, settlement_version from public.events where id = $1",
      [s.eventId],
    );
    expect(row.closed_at).not.toBeNull();
    expect(row.settlement_version).toBe(before + 1);
  });

  it("a member of the paying unit marks; a member of another unit cannot", async () => {
    const s = await closedWithTransferInput();
    const id = await mark(s.alice, s, s.aliceUnit, s.bobUnit);
    const [row] = await db.admin<{ amount: number; created_by: string }>(
      "select amount, created_by from public.transfers where id = $1",
      [id],
    );
    expect(row).toEqual({ amount: 5000, created_by: s.alice });
    await expect(mark(s.bob, s, s.aliceUnit, s.organizerUnit)).rejects.toThrow(/paying unit or an organizer/);
  });

  it("an organizer marks any transfer; an outsider cannot", async () => {
    const s = await closedWithTransferInput();
    await mark(s.organizer, s, s.bobUnit, s.aliceUnit);
    await expect(mark(s.outsider, s, s.bobUnit, s.aliceUnit)).rejects.toThrow(/not a participant/);
  });

  it("a mark calculated on an old version is rejected (no double marking)", async () => {
    const s = await closedWithTransferInput();
    const stale = await version(s);
    await mark(s.alice, s, s.aliceUnit, s.bobUnit);
    await expect(
      db.as(s.organizer, "select public.mark_transfer($1, $2, $3, 5000, $4)", [s.eventId, s.aliceUnit, s.bobUnit, stale]),
    ).rejects.toThrow(/settlement changed/);
    const rows = await db.admin("select id from public.transfers where event_id = $1", [s.eventId]);
    expect(rows).toHaveLength(1);
  });

  it("a unit from another event cannot be used", async () => {
    const s = await closedWithTransferInput();
    const other = await setupEvent();
    await expect(mark(s.organizer, s, s.aliceUnit, other.bobUnit)).rejects.toThrow(/not part of this event/);
  });

  it("transfers cannot be inserted or deleted directly", async () => {
    const s = await closedWithTransferInput();
    await expect(
      db.as(
        s.alice,
        "insert into public.transfers (event_id, from_unit_id, to_unit_id, amount) values ($1, $2, $3, 5000)",
        [s.eventId, s.aliceUnit, s.bobUnit],
      ),
    ).rejects.toThrow(DENIED);
    const id = await mark(s.alice, s, s.aliceUnit, s.bobUnit);
    await expect(db.as(s.organizer, "delete from public.transfers where id = $1", [id])).rejects.toThrow(DENIED);
  });

  it("anyone who may mark may unmark: another member of the paying unit, or an organizer", async () => {
    const s = await closedWithTransferInput();
    const partner = await db.createUser("בן זוג של אליס");
    await db.as(partner, "select public.join_unit($1, $2)", [s.token, s.aliceUnit]);

    const id = await mark(s.alice, s, s.aliceUnit, s.bobUnit);
    await expect(db.as(s.bob, UNMARK, [id])).rejects.toThrow(/paying unit or an organizer/);
    await expect(db.as(s.outsider, UNMARK, [id])).rejects.toThrow(/not found/);

    const before = await version(s);
    await db.as(partner, UNMARK, [id]);
    expect(await db.admin("select id from public.transfers where id = $1", [id])).toHaveLength(0);
    expect(await version(s)).toBe(before + 1);

    const again = await mark(s.alice, s, s.aliceUnit, s.bobUnit);
    await db.as(s.organizer, UNMARK, [again]);
    expect(await db.admin("select id from public.transfers where id = $1", [again])).toHaveLength(0);
  });

  it("unmarking in a completed event moves it back to closed", async () => {
    const s = await closedWithTransferInput();
    const id = await mark(s.alice, s, s.aliceUnit, s.bobUnit);
    await db.as(s.alice, "select public.complete_event($1, $2)", [s.eventId, await version(s)]);
    expect(await status(s)).toBe("completed");
    await db.as(s.alice, UNMARK, [id]);
    expect(await status(s)).toBe("closed");
  });

  it("a mark from an earlier round cannot be unmarked, and nothing can be unmarked while open", async () => {
    const s = await closedWithTransferInput();
    const id = await mark(s.alice, s, s.aliceUnit, s.bobUnit);
    await setStatus(s, "open");
    await expect(db.as(s.organizer, UNMARK, [id])).rejects.toThrow(/only while the event is closed/);
    // A moment later: the new closing time is after the mark.
    await db.admin("update public.transfers set created_at = now() - interval '1 minute' where id = $1", [id]);
    await setStatus(s, "closed");
    await expect(db.as(s.organizer, UNMARK, [id])).rejects.toThrow(/earlier round/);
  });

  it("deleting a whole event with marked transfers still works", async () => {
    const s = await closedWithTransferInput();
    await mark(s.alice, s, s.aliceUnit, s.bobUnit);
    await db.admin("delete from public.events where id = $1", [s.eventId]);
    expect(await db.admin("select id from public.transfers where event_id = $1", [s.eventId])).toHaveLength(0);
  });

  it("complete_event with an old version is rejected", async () => {
    const s = await closedWithTransferInput();
    const stale = await version(s);
    await mark(s.alice, s, s.aliceUnit, s.bobUnit);
    await expect(
      db.as(s.alice, "select public.complete_event($1, $2)", [s.eventId, stale]),
    ).rejects.toThrow(/settlement changed/);
    expect(await status(s)).toBe("closed");
  });

  it("any participant completes a closed event; an outsider cannot", async () => {
    const s = await closedWithTransferInput();
    await expect(
      db.as(s.outsider, "select public.complete_event($1)", [s.eventId]),
    ).rejects.toThrow(/not a participant/);
    await db.as(s.bob, "select public.complete_event($1)", [s.eventId]);
    const [{ status }] = await db.admin<{ status: string }>(
      "select status from public.events where id = $1",
      [s.eventId],
    );
    expect(status).toBe("completed");

    // Reopening from "completed" is for organizers only.
    const reopenedByBob = await db.as(
      s.bob,
      "update public.events set status = 'open' where id = $1 returning id",
      [s.eventId],
    );
    expect(reopenedByBob).toHaveLength(0);
    await setStatus(s, "open");
  });

  it("an open event cannot be completed", async () => {
    const s = await setupEvent();
    await expect(
      db.as(s.organizer, "select public.complete_event($1)", [s.eventId]),
    ).rejects.toThrow(/only a closed event/);
  });
});

describe("save_expense (stage 6)", () => {
  type P = { unit_id: string; headcount_override?: number | null };

  async function save(
    userId: string,
    s: Scenario,
    opts: { id?: string | null; amount?: number; paidBy?: string; participants: P[]; receipt?: string | null },
  ): Promise<string> {
    const [{ id }] = await db.as<{ id: string }>(
      userId,
      "select public.save_expense($1, $2, $3, $4, $5, $6, $7, $8) as id",
      [
        opts.id ?? null,
        s.eventId,
        opts.amount ?? 16_000,
        opts.paidBy ?? s.aliceUnit,
        "  יין  ",
        "2026-12-04",
        opts.receipt ?? null,
        JSON.stringify(opts.participants),
      ],
    );
    return id;
  }

  async function participantsOf(expenseId: string) {
    return db.admin<{ unit_id: string; headcount_override: number | null }>(
      "select unit_id, headcount_override from public.expense_participants where expense_id = $1 order by unit_id",
      [expenseId],
    );
  }

  it("adds an expense with its participants in one step", async () => {
    const s = await setupEvent();
    const id = await save(s.alice, s, {
      participants: [{ unit_id: s.aliceUnit, headcount_override: 2 }, { unit_id: s.organizerUnit }],
    });
    const [row] = await db.admin<{ description: string; expense_date: string; created_by: string }>(
      "select description, expense_date::text, created_by from public.expenses where id = $1",
      [id],
    );
    expect(row).toEqual({ description: "יין", expense_date: "2026-12-04", created_by: s.alice });
    expect(await participantsOf(id)).toEqual(
      [
        { unit_id: s.aliceUnit, headcount_override: 2 },
        { unit_id: s.organizerUnit, headcount_override: null },
      ].sort((a, b) => a.unit_id.localeCompare(b.unit_id)),
    );
  });

  it("editing replaces the participants", async () => {
    const s = await setupEvent();
    const id = await save(s.alice, s, { participants: [{ unit_id: s.aliceUnit }, { unit_id: s.bobUnit }] });
    await save(s.alice, s, { id, amount: 9_000, participants: [{ unit_id: s.organizerUnit }] });
    expect(await participantsOf(id)).toEqual([{ unit_id: s.organizerUnit, headcount_override: null }]);
    const [{ amount }] = await db.admin<{ amount: number }>("select amount from public.expenses where id = $1", [id]);
    expect(amount).toBe(9_000);
  });

  it("an expense without participants, or with the same one twice, is rejected and nothing is saved", async () => {
    const s = await setupEvent();
    await expect(save(s.alice, s, { participants: [] })).rejects.toThrow(/at least one participant/);
    await expect(
      save(s.alice, s, { participants: [{ unit_id: s.aliceUnit }, { unit_id: s.aliceUnit }] }),
    ).rejects.toThrow(/twice/);
    const rows = await db.admin("select id from public.expenses where event_id = $1", [s.eventId]);
    expect(rows).toHaveLength(0);
  });

  it("a user cannot edit someone else's expense through it; an organizer can", async () => {
    const s = await setupEvent();
    const id = await save(s.alice, s, { participants: [{ unit_id: s.aliceUnit }] });
    await expect(save(s.bob, s, { id, amount: 1, participants: [{ unit_id: s.bobUnit }] })).rejects.toThrow(
      /not editable/,
    );
    expect(await participantsOf(id)).toEqual([{ unit_id: s.aliceUnit, headcount_override: null }]);

    await save(s.organizer, s, { id, participants: [{ unit_id: s.bobUnit }] });
    expect(await participantsOf(id)).toEqual([{ unit_id: s.bobUnit, headcount_override: null }]);
  });

  it("an outsider cannot add an expense through it", async () => {
    const s = await setupEvent();
    await expect(save(s.outsider, s, { participants: [{ unit_id: s.aliceUnit }] })).rejects.toThrow(DENIED);
  });

  it("in a closed event nobody adds or edits through it", async () => {
    const s = await setupEvent();
    const id = await save(s.alice, s, { participants: [{ unit_id: s.aliceUnit }] });
    await setStatus(s, "closed");
    for (const user of [s.alice, s.organizer]) {
      await expect(save(user, s, { participants: [{ unit_id: s.aliceUnit }] })).rejects.toThrow(DENIED);
      await expect(save(user, s, { id, amount: 1, participants: [{ unit_id: s.aliceUnit }] })).rejects.toThrow(
        /not editable/,
      );
    }
  });

  it("a per-expense headcount above the unit's headcount is rejected", async () => {
    const s = await setupEvent();
    await expect(
      save(s.alice, s, { participants: [{ unit_id: s.aliceUnit, headcount_override: 4 }] }),
    ).rejects.toThrow(/exceeds the unit headcount/);
  });

  it("a participant from another event is rejected", async () => {
    const s = await setupEvent();
    const other = await setupEvent();
    await expect(save(s.alice, s, { participants: [{ unit_id: other.aliceUnit }] })).rejects.toThrow(/foreign key/);
  });

  it("the receipt path must be inside the event's own folder", async () => {
    const s = await setupEvent();
    const other = await setupEvent();
    await expect(
      save(s.alice, s, { participants: [{ unit_id: s.aliceUnit }], receipt: `${other.eventId}/r.jpg` }),
    ).rejects.toThrow(/expenses_receipt_path_in_event/);
    const id = await save(s.alice, s, { participants: [{ unit_id: s.aliceUnit }], receipt: `${s.eventId}/r.jpg` });
    expect(id).toBeTruthy();
  });
});

describe("stage 8: sign-up, login e-mail, receipts, site admin", () => {
  it("rejects a sign-up whose phone does not match the login e-mail", async () => {
    const real = db.nextPhone();
    const claimed = db.nextPhone();
    await expect(
      db.admin("insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)", [
        crypto.randomUUID(),
        internalEmail(real),
        JSON.stringify({ display_name: "מתחזה", phone: claimed }),
      ]),
    ).rejects.toThrow(/does not match/);
    const profiles = await db.admin("select id from public.profiles where phone = $1", [claimed]);
    expect(profiles).toHaveLength(0);
  });

  it("blocks changing the login e-mail to another phone's e-mail", async () => {
    const user = await db.createUser("משתמשת");
    await expect(
      db.admin("update auth.users set email = $1 where id = $2", [internalEmail(db.nextPhone()), user]),
    ).rejects.toThrow(/cannot be changed/);
    // Other updates (as Supabase does on every sign-in) still work.
    await db.admin("update auth.users set raw_app_meta_data = '{\"x\":1}' where id = $1", [user]);
  });

  it("allows the e-mail to follow a phone changed in the profile (SQL Editor)", async () => {
    const user = await db.createUser("משתמשת");
    const newPhone = db.nextPhone();
    await db.admin("update public.profiles set phone = $1 where id = $2", [newPhone, user]);
    await db.admin("update auth.users set email = $1 where id = $2", [internalEmail(newPhone), user]);
  });

  it("one receipt photo belongs to one expense only", async () => {
    const s = await setupEvent();
    const path = `${s.eventId}/shared.jpg`;
    const first = await addExpense(s.alice, s.eventId, s.aliceUnit, 1000, [s.aliceUnit]);
    const second = await addExpense(s.bob, s.eventId, s.bobUnit, 1000, [s.bobUnit]);
    await db.as(s.alice, "update public.expenses set receipt_path = $1 where id = $2", [path, first]);
    await expect(
      db.as(s.bob, "update public.expenses set receipt_path = $1 where id = $2", [path, second]),
    ).rejects.toThrow(/expenses_receipt_path_unique/);
  });

  it("only a site admin can look up a user by phone", async () => {
    const phone = db.nextPhone();
    const target = await db.createUser("נשכחת", phone);
    const someone = await db.createUser("רגילה");

    await expect(
      db.as(someone, "select * from public.admin_find_user($1)", [phone]),
    ).rejects.toThrow(/site admins only/);
    await expect(
      db.as(someone, "select * from public.admin_find_user($1)", [phone], { site_admin: false }),
    ).rejects.toThrow(/site admins only/);

    const found = await db.as<{ id: string; display_name: string }>(
      someone,
      "select * from public.admin_find_user($1)",
      [phone],
      { site_admin: true },
    );
    expect(found).toEqual([{ id: target, display_name: "נשכחת" }]);
  });
});

describe("keep-alive task (secret key = service_role)", () => {
  async function asServiceRole<T extends Record<string, unknown>>(sql: string): Promise<T[]> {
    await db.admin("set role service_role");
    try {
      return await db.admin<T>(sql);
    } finally {
      await db.admin("reset role");
    }
  }

  it("can run the keep-alive query on events.id", async () => {
    await setupEvent();
    const rows = await asServiceRole<{ id: string }>("select id from public.events limit 1");
    expect(rows).toHaveLength(1);
  });

  it("can read only the id column, and nothing else", async () => {
    await expect(asServiceRole("select name from public.events limit 1")).rejects.toThrow(DENIED);
    await expect(asServiceRole("select invite_token from public.events limit 1")).rejects.toThrow(DENIED);
    await expect(asServiceRole("select id from public.profiles limit 1")).rejects.toThrow(DENIED);
  });
});

describe("manual check script (supabase/tests/rls_check.sql)", () => {
  it("passes every check and leaves no test data behind", async () => {
    const sql = readFileSync(path.resolve(process.cwd(), "supabase", "tests", "rls_check.sql"), "utf8");
    const results = await db.script<{ "בדיקה": string; "תוצאה": string }>(sql);

    expect(results.length).toBeGreaterThanOrEqual(20);
    expect(results.filter((row) => row["תוצאה"] !== "עבר")).toEqual([]);
    const leftovers = await db.admin(
      "select id from auth.users where id = 'a0000000-0000-4000-8000-000000000001'",
    );
    expect(leftovers).toHaveLength(0);
  });
});

describe("receipt photos", () => {
  it("only participants see the event's receipts and can upload while open", async () => {
    const s = await setupEvent();
    const path = `${s.eventId}/receipt.jpg`;
    await db.as(s.alice, "insert into storage.objects (bucket_id, name) values ('receipts', $1)", [path]);

    const byBob = await db.as(s.bob, "select name from storage.objects where name = $1", [path]);
    const byOutsider = await db.as(s.outsider, "select name from storage.objects where name = $1", [
      path,
    ]);
    expect(byBob).toHaveLength(1);
    expect(byOutsider).toHaveLength(0);

    await expect(
      db.as(s.outsider, "insert into storage.objects (bucket_id, name) values ('receipts', $1)", [
        `${s.eventId}/fake.jpg`,
      ]),
    ).rejects.toThrow(DENIED);

    await setStatus(s, "closed");
    await expect(
      db.as(s.alice, "insert into storage.objects (bucket_id, name) values ('receipts', $1)", [
        `${s.eventId}/late.jpg`,
      ]),
    ).rejects.toThrow(DENIED);
  });

  it("only the uploader or an organizer deletes a receipt", async () => {
    const s = await setupEvent();
    const path = `${s.eventId}/receipt.jpg`;
    await db.as(s.alice, "insert into storage.objects (bucket_id, name) values ('receipts', $1)", [path]);
    const byBob = await db.as(s.bob, "delete from storage.objects where name = $1 returning name", [path]);
    expect(byBob).toHaveLength(0);
    const byOrganizer = await db.as(
      s.organizer,
      "delete from storage.objects where name = $1 returning name",
      [path],
    );
    expect(byOrganizer).toHaveLength(1);
  });

  it("the receipts bucket is private", async () => {
    const [{ public: isPublic }] = await db.admin<{ public: boolean }>(
      "select public from storage.buckets where id = 'receipts'",
    );
    expect(isPublic).toBe(false);
  });
});
