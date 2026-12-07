// Database rows -> the types of the calculation engine (lib/calc). Pure code, no database.
import {
  computeBalances,
  splitExpense,
  type Agorot,
  type Expense,
  type SplitMethod,
  type Transfer,
  type Unit,
  type UnitBalance,
  type UnitId,
} from "@/lib/calc";
import type { ExpenseRow, ParticipantRow, TransferRow, UnitRow } from "./types";

/** Keeps the given order: it decides who gets a leftover agora, so callers pass units by creation time. */
export function toCalcUnits(units: UnitRow[]): Unit[] {
  return units.map((u) => ({ id: u.id, name: u.name, headcount: u.headcount }));
}

export function toCalcExpense(
  expense: Pick<ExpenseRow, "id" | "amount" | "paid_by_unit_id">,
  participants: ParticipantRow[],
): Expense {
  return {
    id: expense.id,
    amount: expense.amount,
    paidBy: expense.paid_by_unit_id,
    participants: participants
      .filter((p) => p.expense_id === expense.id)
      .map((p) =>
        p.headcount_override === null ? { unitId: p.unit_id } : { unitId: p.unit_id, headcountOverride: p.headcount_override },
      ),
  };
}

export function toCalcExpenses(
  expenses: Pick<ExpenseRow, "id" | "amount" | "paid_by_unit_id">[],
  participants: ParticipantRow[],
): Expense[] {
  return expenses.map((e) => toCalcExpense(e, participants));
}

export function toCalcTransfers(transfers: TransferRow[]): Transfer[] {
  return transfers.map((t) => ({ from: t.from_unit_id, to: t.to_unit_id, amount: t.amount }));
}

export interface EventCalcInput {
  units: UnitRow[];
  expenses: Pick<ExpenseRow, "id" | "amount" | "paid_by_unit_id">[];
  participants: ParticipantRow[];
  transfers: TransferRow[];
  splitMethod: SplitMethod;
}

/**
 * Every unit's balance under the event's current split method.
 * Returns null when the engine rejects the data (a safety net: the form and the
 * database already prevent bad data); the error is logged for the developer.
 */
export function eventBalances(input: EventCalcInput): UnitBalance[] | null {
  try {
    return computeBalances(
      toCalcUnits(input.units),
      toCalcExpenses(input.expenses, input.participants),
      toCalcTransfers(input.transfers),
      input.splitMethod,
    );
  } catch (error) {
    console.error("balance calculation failed: " + (error as Error).message);
    return null;
  }
}

/** Each participant's share of one expense, or null if the engine rejects it. */
export function expenseShares(
  expense: Pick<ExpenseRow, "id" | "amount" | "paid_by_unit_id">,
  participants: ParticipantRow[],
  units: UnitRow[],
  splitMethod: SplitMethod,
): Map<UnitId, Agorot> | null {
  try {
    return splitExpense(toCalcExpense(expense, participants), toCalcUnits(units), splitMethod);
  } catch (error) {
    console.error("expense split failed: " + (error as Error).message);
    return null;
  }
}
