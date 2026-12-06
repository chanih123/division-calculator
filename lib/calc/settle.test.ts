import { describe, expect, test } from "vitest";
import { computeBalances } from "./balances";
import { restaurant, specUnits, wine, zimmer } from "./fixtures";
import { minimizeTransfers, roundBalancesToShekels, settle } from "./settle";
import type {
  BalanceEntry,
  Expense,
  SettlementTransfer,
  Transfer,
  Unit,
} from "./types";

/** Applies transfers to balances; every balance must end at 0. */
function applyTransfers(
  balances: BalanceEntry[],
  transfers: SettlementTransfer[],
): Map<string, number> {
  const result = new Map(balances.map((b) => [b.unitId, b.balance]));
  for (const t of transfers) {
    result.set(t.from, result.get(t.from)! + t.amount);
    result.set(t.to, result.get(t.to)! - t.amount);
  }
  return result;
}

/**
 * Deterministic pseudo-random generator (Park-Miller), so failures
 * reproduce. Products stay below 2^53, so the math is exact.
 */
function makeRandom(seed: number) {
  let state = seed;
  return (max: number) => {
    state = (state * 48_271) % 2_147_483_647;
    return state % max;
  };
}

describe("settle: the spec example", () => {
  const balances = computeBalances(
    specUnits,
    [zimmer, wine, restaurant],
    [],
    "byHeadcount",
  );

  test("A and B pay C", () => {
    expect(settle(balances)).toEqual([
      { from: "B", to: "C", amount: 52_000 },
      { from: "A", to: "C", amount: 8_000 },
    ]);
  });

  test("transfers zero every balance, at most units - 1 of them", () => {
    const transfers = settle(balances);
    expect(transfers.length).toBeLessThanOrEqual(specUnits.length - 1);
    for (const v of applyTransfers(balances, transfers).values()) {
      expect(v).toBe(0);
    }
  });
});

describe("settle: edge cases", () => {
  test("all balances already zero → no transfers", () => {
    const balances = computeBalances(specUnits, [], [], "byHeadcount");
    expect(settle(balances)).toEqual([]);
  });

  test("a single unit paying for itself → balance 0, no transfers", () => {
    const units: Unit[] = [{ id: "solo", name: "יחיד", headcount: 4 }];
    const expense: Expense = {
      id: "e",
      amount: 33_333,
      paidBy: "solo",
      participants: [{ unitId: "solo" }],
    };
    const balances = computeBalances(units, [expense], [], "byHeadcount");
    expect(balances[0].balance).toBe(0);
    expect(settle(balances)).toEqual([]);
  });

  test("100 ₪ among 3, paid by A → whole shekels that still zero everything", () => {
    const expense: Expense = {
      id: "e",
      amount: 10_000,
      paidBy: "A",
      participants: [{ unitId: "A" }, { unitId: "B" }, { unitId: "C" }],
    };
    const balances = computeBalances(specUnits, [expense], [], "equalPerUnit");
    expect(balances.map((b) => b.balance)).toEqual([6_666, -3_333, -3_333]);

    const transfers = settle(balances);
    expect(transfers).toEqual([
      { from: "B", to: "A", amount: 3_300 },
      { from: "C", to: "A", amount: 3_300 },
    ]);
    const rounded = roundBalancesToShekels(balances);
    for (const v of applyTransfers(rounded, transfers).values()) {
      expect(v).toBe(0);
    }
  });

  test("reopening: marked transfers zero the report, a new expense starts a new one", () => {
    const expenses = [zimmer, wine, restaurant];
    const first = settle(
      computeBalances(specUnits, expenses, [], "byHeadcount"),
    );
    const marked: Transfer[] = first.map((t) => ({ ...t }));

    const afterPaying = computeBalances(specUnits, expenses, marked, "byHeadcount");
    expect(afterPaying.every((b) => b.balance === 0)).toBe(true);
    expect(settle(afterPaying)).toEqual([]);

    const extra: Expense = {
      id: "breakfast",
      amount: 30_000,
      paidBy: "A",
      participants: [{ unitId: "A" }, { unitId: "B" }, { unitId: "C" }],
    };
    const reopened = computeBalances(
      specUnits,
      [...expenses, extra],
      marked,
      "byHeadcount",
    );
    expect(settle(reopened)).toEqual([
      { from: "B", to: "A", amount: 7_500 },
      { from: "C", to: "A", amount: 7_500 },
    ]);
  });
});

describe("minimizeTransfers", () => {
  test("random zero-sum balances are settled exactly in at most n - 1 transfers", () => {
    const random = makeRandom(42);
    for (let round = 0; round < 500; round++) {
      const n = 1 + random(8);
      const balances: BalanceEntry[] = [];
      let sum = 0;
      for (let i = 0; i < n - 1; i++) {
        const balance = random(200_001) - 100_000;
        balances.push({ unitId: `u${i}`, balance });
        sum += balance;
      }
      balances.push({ unitId: `u${n - 1}`, balance: 0 - sum });

      const transfers = minimizeTransfers(balances);
      expect(transfers.length).toBeLessThanOrEqual(Math.max(n - 1, 0));
      for (const t of transfers) {
        expect(t.amount).toBeGreaterThan(0);
        expect(Number.isInteger(t.amount)).toBe(true);
        expect(t.from).not.toBe(t.to);
      }
      for (const v of applyTransfers(balances, transfers).values()) {
        expect(v).toBe(0);
      }
    }
  });

  test("rejects balances that do not sum to zero", () => {
    expect(() =>
      minimizeTransfers([
        { unitId: "a", balance: 100 },
        { unitId: "b", balance: -99 },
      ]),
    ).toThrow();
  });
});

describe("roundBalancesToShekels", () => {
  test("keeps the sum at zero, rounds to whole shekels, moves each by less than a shekel", () => {
    const random = makeRandom(7);
    for (let round = 0; round < 500; round++) {
      const n = 1 + random(8);
      const balances: BalanceEntry[] = [];
      let sum = 0;
      for (let i = 0; i < n - 1; i++) {
        const balance = random(200_001) - 100_000;
        balances.push({ unitId: `u${i}`, balance });
        sum += balance;
      }
      balances.push({ unitId: `u${n - 1}`, balance: 0 - sum });

      const rounded = roundBalancesToShekels(balances);
      expect(rounded.reduce((s, b) => s + b.balance, 0)).toBe(0);
      rounded.forEach((b, i) => {
        expect(b.unitId).toBe(balances[i].unitId);
        expect(b.balance % 100 === 0).toBe(true);
        expect(Math.abs(b.balance - balances[i].balance)).toBeLessThan(100);
      });
    }
  });

  test("settle always returns whole-shekel amounts", () => {
    const random = makeRandom(99);
    for (let round = 0; round < 200; round++) {
      const a = random(100_000) - 50_000;
      const b = random(100_000) - 50_000;
      const balances = [
        { unitId: "a", balance: a },
        { unitId: "b", balance: b },
        { unitId: "c", balance: -a - b },
      ];
      for (const t of settle(balances)) {
        expect(t.amount % 100).toBe(0);
      }
    }
  });
});
