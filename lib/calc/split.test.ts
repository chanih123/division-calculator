import { describe, expect, test } from "vitest";
import { restaurant, specUnits, wine, zimmer } from "./fixtures";
import { splitExpense } from "./split";
import type { Expense } from "./types";

const total = (m: Map<string, number>) =>
  [...m.values()].reduce((a, b) => a + b, 0);

describe("splitExpense: the spec example", () => {
  test("zimmer 1,200 ₪ by headcount → 600 / 300 / 300", () => {
    const shares = splitExpense(zimmer, specUnits, "byHeadcount");
    expect(Object.fromEntries(shares)).toEqual({
      A: 60_000,
      B: 30_000,
      C: 30_000,
    });
  });

  test("wine 160 ₪, A with 2 people and B with 2 → 80 / 80, C not included", () => {
    const shares = splitExpense(wine, specUnits, "byHeadcount");
    expect(Object.fromEntries(shares)).toEqual({ A: 8_000, B: 8_000 });
    expect(shares.has("C")).toBe(false);
  });

  test("restaurant 900 ₪, A and B only → 600 / 300", () => {
    const shares = splitExpense(restaurant, specUnits, "byHeadcount");
    expect(Object.fromEntries(shares)).toEqual({ A: 60_000, B: 30_000 });
  });

  test("zimmer 1,200 ₪ equal per unit → 400 / 400 / 400", () => {
    const shares = splitExpense(zimmer, specUnits, "equalPerUnit");
    expect(Object.fromEntries(shares)).toEqual({
      A: 40_000,
      B: 40_000,
      C: 40_000,
    });
  });

  test("shares sum exactly to the expense amount in every example", () => {
    for (const expense of [zimmer, wine, restaurant]) {
      for (const method of ["byHeadcount", "equalPerUnit"] as const) {
        expect(total(splitExpense(expense, specUnits, method))).toBe(
          expense.amount,
        );
      }
    }
  });
});

describe("splitExpense: headcount override", () => {
  test("has no effect in equal per unit", () => {
    const withOverride: Expense = {
      ...zimmer,
      participants: [
        { unitId: "A", headcountOverride: 1 },
        { unitId: "B" },
        { unitId: "C" },
      ],
    };
    expect(
      Object.fromEntries(splitExpense(withOverride, specUnits, "equalPerUnit")),
    ).toEqual({ A: 40_000, B: 40_000, C: 40_000 });
  });

  test("above the unit's headcount is capped at the headcount", () => {
    const tooMany: Expense = {
      ...zimmer,
      participants: [
        { unitId: "A", headcountOverride: 10 },
        { unitId: "B", headcountOverride: 3 },
        { unitId: "C" },
      ],
    };
    expect(
      Object.fromEntries(splitExpense(tooMany, specUnits, "byHeadcount")),
    ).toEqual({ A: 60_000, B: 30_000, C: 30_000 });
  });
});

describe("splitExpense: rounding", () => {
  test("100 ₪ among 3 units: the extra agora goes to the first unit in event order", () => {
    const expense: Expense = {
      id: "e",
      amount: 10_000,
      paidBy: "C",
      // Listed out of order on purpose: event order decides, not this order.
      participants: [{ unitId: "C" }, { unitId: "B" }, { unitId: "A" }],
    };
    const shares = splitExpense(expense, specUnits, "equalPerUnit");
    expect(Object.fromEntries(shares)).toEqual({ A: 3334, B: 3333, C: 3333 });
    expect(total(shares)).toBe(10_000);
  });
});

describe("splitExpense: invalid input", () => {
  const base: Expense = {
    id: "bad",
    amount: 1000,
    paidBy: "A",
    participants: [{ unitId: "A" }],
  };

  test.each([
    ["unknown participant", { participants: [{ unitId: "X" }] }],
    ["no participants", { participants: [] }],
    ["duplicate participant", { participants: [{ unitId: "A" }, { unitId: "A" }] }],
    ["unknown payer", { paidBy: "X" }],
    ["fractional amount", { amount: 10.5 }],
    ["negative amount", { amount: -100 }],
    ["zero amount", { amount: 0 }],
    ["override below 1", { participants: [{ unitId: "A", headcountOverride: 0 }] }],
  ])("%s throws", (_, patch) => {
    expect(() =>
      splitExpense({ ...base, ...patch } as Expense, specUnits, "byHeadcount"),
    ).toThrow();
  });
});
