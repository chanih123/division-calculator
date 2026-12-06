import { describe, expect, test } from "vitest";
import { computeBalances } from "./balances";
import { restaurant, specUnits, wine, zimmer } from "./fixtures";
import type { Unit } from "./types";

describe("computeBalances", () => {
  test("the spec example by headcount", () => {
    // A paid zimmer 1,200, B paid wine 160, C paid restaurant 900.
    // Shares: A 600+80+600=1,280, B 300+80+300=680, C 300.
    const balances = computeBalances(
      specUnits,
      [zimmer, wine, restaurant],
      [],
      "byHeadcount",
    );
    expect(balances).toEqual([
      { unitId: "A", paid: 120_000, share: 128_000, sent: 0, received: 0, balance: -8_000 },
      { unitId: "B", paid: 16_000, share: 68_000, sent: 0, received: 0, balance: -52_000 },
      { unitId: "C", paid: 90_000, share: 30_000, sent: 0, received: 0, balance: 60_000 },
    ]);
    expect(balances.reduce((s, b) => s + b.balance, 0)).toBe(0);
  });

  test("a unit that takes part in no expense has all zeros", () => {
    const units: Unit[] = [...specUnits, { id: "D", name: "דני", headcount: 1 }];
    const balances = computeBalances(units, [zimmer, wine], [], "byHeadcount");
    expect(balances[3]).toEqual({
      unitId: "D",
      paid: 0,
      share: 0,
      sent: 0,
      received: 0,
      balance: 0,
    });
  });

  test("marked transfers: sending raises the balance, receiving lowers it", () => {
    const balances = computeBalances(
      specUnits,
      [zimmer, wine, restaurant],
      [{ from: "B", to: "C", amount: 50_000 }],
      "byHeadcount",
    );
    expect(balances[1]).toMatchObject({ sent: 50_000, balance: -2_000 });
    expect(balances[2]).toMatchObject({ received: 50_000, balance: 10_000 });
  });

  test("no expenses and no transfers → all zero", () => {
    const balances = computeBalances(specUnits, [], [], "equalPerUnit");
    expect(balances.every((b) => b.balance === 0)).toBe(true);
  });

  test("rejects invalid units and transfers", () => {
    expect(() =>
      computeBalances([{ id: "A", name: "a", headcount: 0 }], [], [], "byHeadcount"),
    ).toThrow();
    expect(() =>
      computeBalances([specUnits[0], specUnits[0]], [], [], "byHeadcount"),
    ).toThrow();
    expect(() =>
      computeBalances(specUnits, [], [{ from: "A", to: "A", amount: 100 }], "byHeadcount"),
    ).toThrow();
    expect(() =>
      computeBalances(specUnits, [], [{ from: "A", to: "X", amount: 100 }], "byHeadcount"),
    ).toThrow();
    expect(() =>
      computeBalances(specUnits, [], [{ from: "A", to: "B", amount: 0 }], "byHeadcount"),
    ).toThrow();
  });
});
