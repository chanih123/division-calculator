import { allocateByWeights } from "./allocate";
import type { Agorot, Expense, SplitMethod, Unit, UnitId } from "./types";

/**
 * Returns each participating unit's share of the expense, in agorot.
 * Only participating units appear in the result. Participants are ordered
 * by their position in `units`, which decides ties when leftover agorot
 * are handed out.
 */
export function splitExpense(
  expense: Expense,
  units: Unit[],
  method: SplitMethod,
): Map<UnitId, Agorot> {
  if (!Number.isSafeInteger(expense.amount) || expense.amount <= 0) {
    throw new Error(
      `expense ${expense.id}: amount must be a positive integer, got ${expense.amount}`,
    );
  }
  if (!units.some((u) => u.id === expense.paidBy)) {
    throw new Error(`expense ${expense.id}: unknown payer ${expense.paidBy}`);
  }
  if (expense.participants.length === 0) {
    throw new Error(`expense ${expense.id}: has no participants`);
  }

  const unitIndex = new Map(units.map((u, i) => [u.id, i]));
  const seen = new Set<UnitId>();
  for (const p of expense.participants) {
    if (!unitIndex.has(p.unitId)) {
      throw new Error(`expense ${expense.id}: unknown unit ${p.unitId}`);
    }
    if (seen.has(p.unitId)) {
      throw new Error(`expense ${expense.id}: duplicate unit ${p.unitId}`);
    }
    seen.add(p.unitId);
    if (
      p.headcountOverride !== undefined &&
      (!Number.isSafeInteger(p.headcountOverride) || p.headcountOverride < 1)
    ) {
      throw new Error(
        `expense ${expense.id}: headcount override must be a positive integer, got ${p.headcountOverride}`,
      );
    }
  }

  const participants = [...expense.participants].sort(
    (a, b) => unitIndex.get(a.unitId)! - unitIndex.get(b.unitId)!,
  );
  const weights = participants.map((p) => {
    if (method === "equalPerUnit") return 1;
    const unit = units[unitIndex.get(p.unitId)!];
    return Math.min(p.headcountOverride ?? unit.headcount, unit.headcount);
  });

  const shares = allocateByWeights(expense.amount, weights);
  return new Map(participants.map((p, i) => [p.unitId, shares[i]]));
}
