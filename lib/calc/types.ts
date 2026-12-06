/** Money amount in agorot (1 shekel = 100 agorot). Always an integer. */
export type Agorot = number;

export type UnitId = string;

/**
 * How an event splits each expense among its participating units.
 * - byHeadcount: proportional to each unit's headcount for that expense.
 * - equalPerUnit: every participating unit pays the same share.
 */
export type SplitMethod = "byHeadcount" | "equalPerUnit";

/** A payment unit: a family or a single person. */
export interface Unit {
  id: UnitId;
  name: string;
  headcount: number;
}

export interface ExpenseParticipant {
  unitId: UnitId;
  /**
   * Headcount for this expense only. Capped at the unit's headcount.
   * Ignored by the equalPerUnit method.
   */
  headcountOverride?: number;
}

export interface Expense {
  id: string;
  amount: Agorot;
  paidBy: UnitId;
  participants: ExpenseParticipant[];
}

/** A transfer between units that someone marked as paid. */
export interface Transfer {
  from: UnitId;
  to: UnitId;
  amount: Agorot;
}

export interface UnitBalance {
  unitId: UnitId;
  /** Total of expenses this unit paid. */
  paid: Agorot;
  /** Total of this unit's shares in all expenses. */
  share: Agorot;
  /** Total of marked transfers this unit sent. */
  sent: Agorot;
  /** Total of marked transfers this unit received. */
  received: Agorot;
  /** paid - share + sent - received. Positive: owed money. Negative: owes. */
  balance: Agorot;
}

/** A balance entry, the input of the settlement functions. */
export interface BalanceEntry {
  unitId: UnitId;
  balance: Agorot;
}

/** A transfer suggested by the settlement report. */
export interface SettlementTransfer {
  from: UnitId;
  to: UnitId;
  amount: Agorot;
}
