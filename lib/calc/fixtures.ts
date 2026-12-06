import type { Expense, Unit } from "./types";

/** The example from the spec: A has 6 people, B and C have 3 each. */
export const specUnits: Unit[] = [
  { id: "A", name: "משפחה א'", headcount: 6 },
  { id: "B", name: "משפחה ב'", headcount: 3 },
  { id: "C", name: "משפחה ג'", headcount: 3 },
];

export const zimmer: Expense = {
  id: "zimmer",
  amount: 120_000,
  paidBy: "A",
  participants: [{ unitId: "A" }, { unitId: "B" }, { unitId: "C" }],
};

export const wine: Expense = {
  id: "wine",
  amount: 16_000,
  paidBy: "B",
  participants: [
    { unitId: "A", headcountOverride: 2 },
    { unitId: "B", headcountOverride: 2 },
  ],
};

/** Paid by C, who did not eat there. */
export const restaurant: Expense = {
  id: "restaurant",
  amount: 90_000,
  paidBy: "C",
  participants: [{ unitId: "A" }, { unitId: "B" }],
};
