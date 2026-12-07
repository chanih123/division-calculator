import { afterEach, describe, expect, it, vi } from "vitest";
import { eventMessages } from "@/lib/events/messages";
import { expenseDbErrorMessage } from "./errors";
import { describeBalance, dayLabel, formatShekels, groupByDay, joinNames, participantsSummary } from "./format";
import { expenseIconKind } from "./icon";
import { expenseMessages } from "./messages";
import { expensePermissions } from "./permissions";
import { eventBalances, expenseShares, toCalcExpense, toCalcExpenses, toCalcTransfers, toCalcUnits } from "./to-calc";
import type { ExpenseRow, ParticipantRow, UnitRow } from "./types";
import {
  agorotToInput,
  fitWithin,
  isInEventFolder,
  isReceiptPathFor,
  isValidDay,
  parseShekels,
  todayInIsrael,
  validateExpenseForm,
  validateReceiptFile,
  type ExpenseFormInput,
} from "./validation";

// The example from docs/spec.md, as rows from the database.
const units: UnitRow[] = [
  { id: "A", name: "משפחה א'", headcount: 6 },
  { id: "B", name: "משפחה ב'", headcount: 3 },
  { id: "C", name: "משפחה ג'", headcount: 3 },
];

function expense(id: string, amount: number, paidBy: string, day = "2026-12-04", createdAt = "1"): ExpenseRow {
  return {
    id,
    amount,
    paid_by_unit_id: paidBy,
    description: id,
    expense_date: day,
    receipt_path: null,
    created_by: "u1",
    created_at: createdAt,
  };
}

const expenses: ExpenseRow[] = [
  expense("zimmer", 120_000, "A", "2026-12-04", "1"),
  expense("wine", 16_000, "B", "2026-12-04", "2"),
  expense("restaurant", 90_000, "C", "2026-12-05", "3"),
];

const participants: ParticipantRow[] = [
  { expense_id: "zimmer", unit_id: "A", headcount_override: null },
  { expense_id: "zimmer", unit_id: "B", headcount_override: null },
  { expense_id: "zimmer", unit_id: "C", headcount_override: null },
  { expense_id: "wine", unit_id: "A", headcount_override: 2 },
  { expense_id: "wine", unit_id: "B", headcount_override: 2 },
  { expense_id: "restaurant", unit_id: "A", headcount_override: null },
  { expense_id: "restaurant", unit_id: "B", headcount_override: null },
];

const balanceOf = (rows: { unitId: string; balance: number }[] | null) =>
  Object.fromEntries((rows ?? []).map((r) => [r.unitId, r.balance]));

describe("database rows -> calculation engine", () => {
  it("maps units, keeping their order", () => {
    expect(toCalcUnits(units)).toEqual([
      { id: "A", name: "משפחה א'", headcount: 6 },
      { id: "B", name: "משפחה ב'", headcount: 3 },
      { id: "C", name: "משפחה ג'", headcount: 3 },
    ]);
  });

  it("maps an expense with only its own participants; null headcount means no override", () => {
    expect(toCalcExpense(expenses[1], participants)).toEqual({
      id: "wine",
      amount: 16_000,
      paidBy: "B",
      participants: [
        { unitId: "A", headcountOverride: 2 },
        { unitId: "B", headcountOverride: 2 },
      ],
    });
    const zimmer = toCalcExpense(expenses[0], participants);
    expect(zimmer.participants).toEqual([{ unitId: "A" }, { unitId: "B" }, { unitId: "C" }]);
    expect("headcountOverride" in zimmer.participants[0]).toBe(false);
  });

  it("maps transfers", () => {
    expect(toCalcTransfers([{ from_unit_id: "B", to_unit_id: "C", amount: 500 }])).toEqual([
      { from: "B", to: "C", amount: 500 },
    ]);
  });

  it("the spec example, by headcount: A owes 80, B owes 520, C is owed 600", () => {
    const rows = eventBalances({ units, expenses, participants, transfers: [], splitMethod: "byHeadcount" });
    expect(balanceOf(rows)).toEqual({ A: -8_000, B: -52_000, C: 60_000 });
  });

  it("the same expenses, equal per unit: A is owed 270, B owes 770, C is owed 500", () => {
    const rows = eventBalances({ units, expenses, participants, transfers: [], splitMethod: "equalPerUnit" });
    expect(balanceOf(rows)).toEqual({ A: 27_000, B: -77_000, C: 50_000 });
  });

  it("marked transfers count in the balance", () => {
    const rows = eventBalances({
      units,
      expenses,
      participants,
      transfers: [{ from_unit_id: "B", to_unit_id: "C", amount: 52_000 }],
      splitMethod: "byHeadcount",
    });
    expect(balanceOf(rows)).toEqual({ A: -8_000, B: 0, C: 8_000 });
  });

  it("no expenses: everyone is even", () => {
    const rows = eventBalances({ units, expenses: [], participants: [], transfers: [], splitMethod: "byHeadcount" });
    expect(balanceOf(rows)).toEqual({ A: 0, B: 0, C: 0 });
  });

  describe("safety net", () => {
    afterEach(() => vi.restoreAllMocks());

    it("returns null instead of throwing when the engine rejects the data", () => {
      const log = vi.spyOn(console, "error").mockImplementation(() => {});
      const broken = [expense("lonely", 1_000, "A")]; // no participants
      expect(eventBalances({ units, expenses: broken, participants: [], transfers: [], splitMethod: "byHeadcount" })).toBeNull();
      expect(expenseShares(broken[0], [], units, "byHeadcount")).toBeNull();
      expect(log).toHaveBeenCalled();
    });
  });

  it("shares of one expense, with leftover agorot going to the first unit", () => {
    const coffee = expense("coffee", 1_000, "A");
    const all = units.map((u) => ({ expense_id: "coffee", unit_id: u.id, headcount_override: null }));
    expect(Object.fromEntries(expenseShares(coffee, all, units, "byHeadcount")!)).toEqual({ A: 500, B: 250, C: 250 });
    expect(Object.fromEntries(expenseShares(coffee, all, units, "equalPerUnit")!)).toEqual({ A: 334, B: 333, C: 333 });
  });

  it("toCalcExpenses keeps one engine expense per row", () => {
    expect(toCalcExpenses(expenses, participants).map((e) => e.id)).toEqual(["zimmer", "wine", "restaurant"]);
  });
});

describe("amount parsing", () => {
  it.each([
    ["160", 16_000],
    ["160.5", 16_050],
    ["160,50", 16_050],
    ["45.90", 4_590],
    [".5", 50],
    ["1,200", 120_000],
    ["1,200.75", 120_075],
    [" 160 ₪ ", 16_000],
    ["0.01", 1],
    ["1000000", 100_000_000],
  ])("%s -> %i agorot", (input, agorot) => {
    expect(parseShekels(input)).toEqual({ ok: true, agorot });
  });

  it.each([
    ["", expenseMessages.amountRequired],
    ["   ", expenseMessages.amountRequired],
    ["0", expenseMessages.amountNotPositive],
    ["0.00", expenseMessages.amountNotPositive],
    ["-5", expenseMessages.amountNotPositive],
    ["12.345", expenseMessages.amountTooManyDecimals],
    ["1000000.01", expenseMessages.amountTooLarge],
    ["99999999", expenseMessages.amountTooLarge],
    ["abc", expenseMessages.amountInvalid],
    ["1.2.3", expenseMessages.amountInvalid],
    ["12,34,5", expenseMessages.amountInvalid],
    [".", expenseMessages.amountInvalid],
  ])("%j is rejected", (input, error) => {
    expect(parseShekels(input)).toEqual({ ok: false, error });
  });

  it("agorot back to the field text", () => {
    expect(agorotToInput(16_000)).toBe("160");
    expect(agorotToInput(4_590)).toBe("45.90");
    expect(agorotToInput(5)).toBe("0.05");
    for (const a of [1, 99, 100, 12_345, 100_000_000]) {
      expect(parseShekels(agorotToInput(a))).toEqual({ ok: true, agorot: a });
    }
  });
});

describe("expense form validation", () => {
  const valid: ExpenseFormInput = {
    amount: "160",
    description: "  יין ",
    paidBy: "B",
    date: "2026-12-04",
    participants: [
      { unitId: "A", headcount: 2 },
      { unitId: "B", headcount: 3 },
    ],
  };

  it("a valid form gives agorot, a trimmed description, and overrides only for lowered headcounts", () => {
    expect(validateExpenseForm(valid, units)).toEqual({
      ok: true,
      value: {
        amount: 16_000,
        description: "יין",
        paidBy: "B",
        date: "2026-12-04",
        participants: [
          { unitId: "A", headcountOverride: 2 },
          { unitId: "B", headcountOverride: null },
        ],
      },
    });
  });

  it("no participants", () => {
    const r = validateExpenseForm({ ...valid, participants: [] }, units);
    expect(r).toEqual({ ok: false, errors: { participants: expenseMessages.participantsRequired } });
  });

  it("unknown participants are ignored, so only unknown ones means none", () => {
    const r = validateExpenseForm({ ...valid, participants: [{ unitId: "X", headcount: 1 }] }, units);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.participants).toBe(expenseMessages.participantsRequired);
  });

  it("a headcount above the unit's headcount, or below 1", () => {
    for (const headcount of [0, 4, 1.5]) {
      const r = validateExpenseForm({ ...valid, participants: [{ unitId: "B", headcount }] }, units);
      expect(r).toEqual({ ok: false, errors: { participants: expenseMessages.headcountRange("משפחה ב'", 3) } });
    }
  });

  it("collects every field error at once", () => {
    const r = validateExpenseForm(
      { amount: "0", description: "x".repeat(201), paidBy: "nobody", date: "2026-02-30", participants: [] },
      units,
    );
    expect(r).toEqual({
      ok: false,
      errors: {
        amount: expenseMessages.amountNotPositive,
        description: expenseMessages.descriptionTooLong,
        paidBy: expenseMessages.paidByRequired,
        date: expenseMessages.dateInvalid,
        participants: expenseMessages.participantsRequired,
      },
    });
  });

  it("days", () => {
    expect(isValidDay("2026-12-04")).toBe(true);
    expect(isValidDay("2028-02-29")).toBe(true);
    expect(isValidDay("2026-02-29")).toBe(false);
    expect(isValidDay("2026-13-01")).toBe(false);
    expect(isValidDay("04/12/2026")).toBe(false);
    expect(isValidDay("")).toBe(false);
  });

  it("today is taken in Israel's time zone", () => {
    // 23:30 UTC on Dec 4 is already Dec 5 in Israel.
    expect(todayInIsrael(new Date("2026-12-04T23:30:00Z"))).toBe("2026-12-05");
    expect(todayInIsrael(new Date("2026-12-04T12:00:00Z"))).toBe("2026-12-04");
  });

  it("receipt files", () => {
    expect(validateReceiptFile({ type: "image/jpeg", size: 3_000_000 })).toBeUndefined();
    expect(validateReceiptFile({ type: "image/heic", size: 3_000_000 })).toBeUndefined();
    expect(validateReceiptFile({ type: "application/pdf", size: 1_000 })).toBe(expenseMessages.receiptNotImage);
    expect(validateReceiptFile({ type: "image/png", size: 30 * 1024 * 1024 })).toBe(expenseMessages.receiptTooLarge);
  });

  it("receipt paths must be the app's own shape, inside the event", () => {
    const ev = "e0000000-0000-4000-8000-000000000001";
    const file = "0b6f3a3e-1c2d-4e5f-8a9b-0c1d2e3f4a5b.jpg";
    expect(isReceiptPathFor(ev, `${ev}/${file}`)).toBe(true);
    expect(isReceiptPathFor(ev, `e0000000-0000-4000-8000-000000000002/${file}`)).toBe(false);
    expect(isReceiptPathFor(ev, `${ev}/../x/${file}`)).toBe(false);
    expect(isReceiptPathFor(ev, `${ev}/receipt.jpg`)).toBe(false);
    expect(isReceiptPathFor(ev, "")).toBe(false);
  });

  it("only files directly inside the expense's event folder may be deleted", () => {
    const ev = "e0000000-0000-4000-8000-000000000001";
    expect(isInEventFolder(ev, `${ev}/0b6f3a3e-1c2d-4e5f-8a9b-0c1d2e3f4a5b.jpg`)).toBe(true);
    expect(isInEventFolder(ev, `${ev}/old-name.png`)).toBe(true);
    expect(isInEventFolder(ev, "e0000000-0000-4000-8000-000000000002/a.jpg")).toBe(false);
    expect(isInEventFolder(ev, `${ev}/../e0000000-0000-4000-8000-000000000002/a.jpg`)).toBe(false);
    expect(isInEventFolder(ev, `${ev}/sub/a.jpg`)).toBe(false);
    expect(isInEventFolder(ev, `${ev}/..`)).toBe(false);
    expect(isInEventFolder(ev, `${ev}/`)).toBe(false);
    expect(isInEventFolder(ev, "a.jpg")).toBe(false);
    expect(isInEventFolder("", "/a.jpg")).toBe(false);
  });

  it("compressed photo size", () => {
    expect(fitWithin(4000, 3000, 1600)).toEqual({ width: 1600, height: 1200 });
    expect(fitWithin(3000, 4000, 1600)).toEqual({ width: 1200, height: 1600 });
    expect(fitWithin(800, 600, 1600)).toEqual({ width: 800, height: 600 });
  });
});

describe("formatting", () => {
  it("shekels, with agorot only when there are any", () => {
    expect(formatShekels(120_000)).toBe("1,200 ₪");
    expect(formatShekels(3_333)).toBe("33.33 ₪");
    expect(formatShekels(250)).toBe("2.50 ₪");
    expect(formatShekels(-8_000)).toBe("80 ₪");
    expect(formatShekels(0)).toBe("0 ₪");
  });

  it("balances in words", () => {
    expect(describeBalance(-8_000)).toEqual({ kind: "owes", text: "חייב 80 ₪" });
    expect(describeBalance(60_000)).toEqual({ kind: "owed", text: "מגיע לו 600 ₪" });
    expect(describeBalance(0)).toEqual({ kind: "even", text: "מאוזן" });
  });

  it("day headers", () => {
    expect(dayLabel("2026-12-04")).toBe("שישי · 4.12");
    expect(dayLabel("2026-12-05")).toBe("שבת · 5.12");
    expect(dayLabel("2026-12-06")).toBe("ראשון · 6.12");
  });

  it("groups by day with the day's total, oldest first", () => {
    const shuffled = [expenses[2], expenses[1], expenses[0]];
    const groups = groupByDay(shuffled);
    expect(groups.map((g) => [g.label, g.total, g.items.map((e) => e.id)])).toEqual([
      ["שישי · 4.12", 136_000, ["zimmer", "wine"]],
      ["שבת · 5.12", 90_000, ["restaurant"]],
    ]);
  });

  it("names joined in Hebrew", () => {
    expect(joinNames([])).toBe("");
    expect(joinNames(["כהן"])).toBe("כהן");
    expect(joinNames(["כהן", "לוי"])).toBe("כהן ולוי");
    expect(joinNames(["כהן", "לוי", "מזרחי"])).toBe("כהן, לוי ומזרחי");
  });

  it("who takes part, in a few words", () => {
    const of = (id: string) => participants.filter((p) => p.expense_id === id);
    expect(participantsSummary(of("zimmer"), units, "byHeadcount")).toBe("כולם");
    expect(participantsSummary(of("wine"), units, "byHeadcount")).toBe("4 נפשות");
    expect(participantsSummary(of("wine"), units, "equalPerUnit")).toBe("משפחה א' ומשפחה ב'");
    expect(participantsSummary(of("restaurant"), units, "byHeadcount")).toBe("משפחה א' ומשפחה ב'");
  });
});

describe("expense icons", () => {
  it.each([
    ["צימר", "home"],
    ["לינה במלון", "home"],
    ["יין", "drink"],
    ["ביירה? לא, בירה", "drink"],
    ["מסעדה", "food"],
    ["ארוחת ערב ויין", "food"],
    ["קניות בסופר", "cart"],
    ["דלק", "car"],
    ["כרטיסים לפארק", "ticket"],
    ["משהו אחר", "receipt"],
    ["", "receipt"],
  ])("%s -> %s", (description, kind) => {
    expect(expenseIconKind(description)).toBe(kind);
  });

  it("no description", () => {
    expect(expenseIconKind(null)).toBe("receipt");
  });
});

describe("expense permissions", () => {
  const author = { createdBy: "alice" };

  it("anyone adds while open; nobody after", () => {
    expect(expensePermissions({ userId: "bob", isOrganizer: false, status: "open" }).add).toBe(true);
    expect(expensePermissions({ userId: "bob", isOrganizer: true, status: "closed" }).add).toBe(false);
    expect(expensePermissions({ userId: "bob", isOrganizer: true, status: "completed" }).add).toBe(false);
  });

  it("the author or an organizer edits and deletes, only while open", () => {
    expect(expensePermissions({ userId: "alice", isOrganizer: false, status: "open" }, author)).toEqual({
      add: true,
      edit: true,
      delete: true,
    });
    expect(expensePermissions({ userId: "bob", isOrganizer: false, status: "open" }, author)).toMatchObject({
      edit: false,
      delete: false,
    });
    expect(expensePermissions({ userId: "org", isOrganizer: true, status: "open" }, author)).toMatchObject({
      edit: true,
      delete: true,
    });
    expect(expensePermissions({ userId: "alice", isOrganizer: true, status: "closed" }, author)).toMatchObject({
      edit: false,
      delete: false,
    });
  });
});

describe("database errors", () => {
  it("in Hebrew", () => {
    expect(expenseDbErrorMessage({ message: "an expense needs at least one participant" })).toBe(
      expenseMessages.participantsRequired,
    );
    expect(expenseDbErrorMessage({ message: "headcount for this expense exceeds the unit headcount" })).toBe(
      expenseMessages.headcountExceeds,
    );
    expect(expenseDbErrorMessage({ code: "42501", message: "expense not found or not editable" })).toBe(
      eventMessages.notAllowed,
    );
    expect(expenseDbErrorMessage({ code: "23503", message: "violates foreign key constraint" })).toBe(
      expenseMessages.unitGone,
    );
    expect(expenseDbErrorMessage({ code: "42501", message: "new row violates row-level security policy" })).toBe(
      eventMessages.notAllowed,
    );
  });
});
