import { splitExpense } from "./split";
import type {
  Expense,
  SplitMethod,
  Transfer,
  Unit,
  UnitBalance,
} from "./types";

/**
 * Computes every unit's balance: paid - share + sent - received.
 * Returns one row per unit, in the order of `units`, including units
 * that took part in nothing.
 */
export function computeBalances(
  units: Unit[],
  expenses: Expense[],
  transfers: Transfer[],
  method: SplitMethod,
): UnitBalance[] {
  const rows = new Map<string, UnitBalance>();
  for (const unit of units) {
    if (!Number.isSafeInteger(unit.headcount) || unit.headcount < 1) {
      throw new Error(
        `unit ${unit.id}: headcount must be a positive integer, got ${unit.headcount}`,
      );
    }
    if (rows.has(unit.id)) {
      throw new Error(`duplicate unit ${unit.id}`);
    }
    rows.set(unit.id, {
      unitId: unit.id,
      paid: 0,
      share: 0,
      sent: 0,
      received: 0,
      balance: 0,
    });
  }

  for (const expense of expenses) {
    const shares = splitExpense(expense, units, method);
    rows.get(expense.paidBy)!.paid += expense.amount;
    for (const [unitId, share] of shares) {
      rows.get(unitId)!.share += share;
    }
  }

  for (const t of transfers) {
    if (!Number.isSafeInteger(t.amount) || t.amount <= 0) {
      throw new Error(`transfer amount must be a positive integer, got ${t.amount}`);
    }
    if (t.from === t.to) {
      throw new Error(`transfer from a unit to itself: ${t.from}`);
    }
    const from = rows.get(t.from);
    const to = rows.get(t.to);
    if (!from || !to) {
      throw new Error(`transfer with unknown unit: ${t.from} -> ${t.to}`);
    }
    from.sent += t.amount;
    to.received += t.amount;
  }

  return units.map((unit) => {
    const row = rows.get(unit.id)!;
    row.balance = row.paid - row.share + row.sent - row.received;
    return row;
  });
}
