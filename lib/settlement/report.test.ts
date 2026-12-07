import { describe, expect, it } from "vitest";
import { computeBalances, type Expense, type Transfer, type Unit } from "@/lib/calc";
import type { MarkedTransferRow } from "@/lib/expenses/types";
import { buildReport, formatWholeShekels, pendingTransfers, toWholeShekels } from "./report";

const ILS = 100;

// The report mockup (docs/design/report.png): Cohen 6, Levi 3, Mizrahi 3.
const units: Unit[] = [
  { id: "cohen", name: "משפחת כהן", headcount: 6 },
  { id: "levi", name: "משפחת לוי", headcount: 3 },
  { id: "mizrahi", name: "משפחת מזרחי", headcount: 3 },
];
const expenses: Expense[] = [
  {
    id: "zimmer",
    amount: 1200 * ILS,
    paidBy: "cohen",
    participants: [{ unitId: "cohen" }, { unitId: "levi" }, { unitId: "mizrahi" }],
  },
  {
    id: "wine",
    amount: 160 * ILS,
    paidBy: "levi",
    participants: [
      { unitId: "cohen", headcountOverride: 2 },
      { unitId: "levi", headcountOverride: 2 },
    ],
  },
  { id: "restaurant", amount: 900 * ILS, paidBy: "mizrahi", participants: [{ unitId: "cohen" }, { unitId: "levi" }] },
];

const CLOSED_AT = "2026-12-07T10:00:00.000Z";
let seq = 0;
function row(t: Transfer, createdAt = "2026-12-07T11:00:00.000Z"): MarkedTransferRow {
  seq += 1;
  return {
    id: `t${seq}`,
    from_unit_id: t.from,
    to_unit_id: t.to,
    amount: t.amount,
    created_by: "user",
    created_at: createdAt,
  };
}

function report(us: Unit[], es: Expense[], rows: MarkedTransferRow[], closedAt: string | null = CLOSED_AT) {
  const transfers = rows.map((r) => ({ from: r.from_unit_id, to: r.to_unit_id, amount: r.amount }));
  return buildReport({ balances: computeBalances(us, es, transfers, "byHeadcount"), transfers: rows, closedAt });
}

describe("settlement report", () => {
  it("matches the mockup: Levi -> Mizrahi 520, Cohen -> Mizrahi 80, and the summary", () => {
    const r = report(units, expenses, []);
    expect(r.pending).toEqual([
      { from: "levi", to: "mizrahi", amount: 520 * ILS, shekels: 520 },
      { from: "cohen", to: "mizrahi", amount: 80 * ILS, shekels: 80 },
    ]);
    expect(r.paid).toEqual([]);
    expect(r.isSettled).toBe(false);
    expect(r.totalShekels).toBe(2260);
    expect(r.summary).toEqual([
      { unitId: "cohen", shareShekels: 1280, paidShekels: 1200 },
      { unitId: "levi", shareShekels: 680, paidShekels: 160 },
      { unitId: "mizrahi", shareShekels: 300, paidShekels: 900 },
    ]);
    expect(r.roundingNote).toBe(false);
  });

  it("a marked transfer leaves the pending list and appears as paid", () => {
    const marked = row({ from: "levi", to: "mizrahi", amount: 520 * ILS });
    const r = report(units, expenses, [marked]);
    expect(r.pending).toEqual([{ from: "cohen", to: "mizrahi", amount: 80 * ILS, shekels: 80 }]);
    expect(r.paid).toEqual([
      { id: marked.id, from: "levi", to: "mizrahi", amount: 520 * ILS, shekels: 520, createdBy: "user" },
    ]);
    expect(r.isSettled).toBe(false);
  });

  it("when everything is marked, the report is settled", () => {
    const r = report(units, expenses, [
      row({ from: "levi", to: "mizrahi", amount: 520 * ILS }),
      row({ from: "cohen", to: "mizrahi", amount: 80 * ILS }),
    ]);
    expect(r.pending).toEqual([]);
    expect(r.paid).toHaveLength(2);
    expect(r.isSettled).toBe(true);
  });

  it("after reopening and a new expense, only the difference is pending and old marks are not listed", () => {
    const oldMarks = [
      row({ from: "levi", to: "mizrahi", amount: 520 * ILS }, "2026-12-06T12:00:00.000Z"),
      row({ from: "cohen", to: "mizrahi", amount: 80 * ILS }, "2026-12-06T12:00:00.000Z"),
    ];
    const more: Expense[] = [
      ...expenses,
      {
        id: "ice-cream",
        amount: 120 * ILS,
        paidBy: "levi",
        participants: [{ unitId: "cohen" }, { unitId: "levi" }, { unitId: "mizrahi" }],
      },
    ];
    const r = report(units, more, oldMarks);
    expect(r.pending).toEqual([
      { from: "cohen", to: "levi", amount: 60 * ILS, shekels: 60 },
      { from: "mizrahi", to: "levi", amount: 30 * ILS, shekels: 30 },
    ]);
    expect(r.paid).toEqual([]);
    expect(r.totalShekels).toBe(2380);
  });

  it("before the first close nothing is listed as paid", () => {
    const r = report(units, expenses, [row({ from: "levi", to: "mizrahi", amount: 520 * ILS })], null);
    expect(r.paid).toEqual([]);
  });

  it("333.33 ₪: shown as 333 ₪, marked in exact agorot, and the event is settled", () => {
    const three: Unit[] = [
      { id: "a", name: "א", headcount: 1 },
      { id: "b", name: "ב", headcount: 1 },
      { id: "c", name: "ג", headcount: 1 },
    ];
    const dinner: Expense[] = [
      { id: "dinner", amount: 1000 * ILS, paidBy: "a", participants: [{ unitId: "a" }, { unitId: "b" }, { unitId: "c" }] },
    ];
    const before = report(three, dinner, []);
    expect(before.pending.map((t) => t.shekels)).toEqual([333, 333]);
    // Exact agorot, not the rounded 333 ₪ (one leftover agora goes to someone).
    for (const t of before.pending) expect([33333, 33334]).toContain(t.amount);

    // "I paid" saves the exact amount of each pending transfer.
    const marks = before.pending.map((t) => row({ from: t.from, to: t.to, amount: t.amount }));
    const after = report(three, dinner, marks);
    const transfers = marks.map((m) => ({ from: m.from_unit_id, to: m.to_unit_id, amount: m.amount }));
    expect(computeBalances(three, dinner, transfers, "byHeadcount").map((b) => b.balance)).toEqual([0, 0, 0]);
    expect(after.pending).toEqual([]);
    expect(after.isSettled).toBe(true);
    expect(after.paid.map((p) => p.shekels)).toEqual([333, 333]);
  });

  it("a transfer that rounds to 0 ₪ is not shown and does not block completion", () => {
    expect(
      pendingTransfers([
        { unitId: "a", balance: 30 },
        { unitId: "b", balance: -30 },
      ]),
    ).toEqual([]);
    const r = buildReport({
      balances: [
        { unitId: "a", paid: 0, share: 0, sent: 0, received: 0, balance: 49 },
        { unitId: "b", paid: 0, share: 0, sent: 0, received: 0, balance: -49 },
      ],
      transfers: [],
      closedAt: CLOSED_AT,
    });
    expect(r.pending).toEqual([]);
    expect(r.isSettled).toBe(true);
  });

  it("the rounding note appears only when the rounded rows do not add up to the total", () => {
    const three: Unit[] = [
      { id: "a", name: "א", headcount: 1 },
      { id: "b", name: "ב", headcount: 1 },
      { id: "c", name: "ג", headcount: 1 },
    ];
    const dinner: Expense[] = [
      { id: "dinner", amount: 100 * ILS, paidBy: "a", participants: [{ unitId: "a" }, { unitId: "b" }, { unitId: "c" }] },
    ];
    // Shares 33.33 / 33.33 / 33.34 -> 33 + 33 + 33 = 99, total 100.
    expect(report(three, dinner, []).roundingNote).toBe(true);
    expect(report(units, expenses, []).roundingNote).toBe(false);
  });
});

describe("whole shekels", () => {
  it("rounds to the nearest shekel", () => {
    expect(toWholeShekels(33333)).toBe(333);
    expect(toWholeShekels(33350)).toBe(334);
    expect(toWholeShekels(49)).toBe(0);
    expect(toWholeShekels(-8049)).toBe(-80);
  });

  it("formats with a thousands separator", () => {
    expect(formatWholeShekels(2260)).toBe("2,260 ₪");
    expect(formatWholeShekels(-80)).toBe("80 ₪");
  });
});
