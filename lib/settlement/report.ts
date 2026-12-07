// The settlement report: who still pays whom, what was marked paid, and the summary per unit.
// Pure code, no database. Uses the calculation engine (lib/calc) without changing it.
import { minimizeTransfers, type Agorot, type UnitBalance, type UnitId } from "@/lib/calc";
import type { MarkedTransferRow } from "@/lib/expenses/types";

/** Agorot -> whole shekels, to the nearest shekel (display only). */
export function toWholeShekels(agorot: Agorot): number {
  return Math.sign(agorot) * Math.round(Math.abs(agorot) / 100);
}

export interface PendingTransfer {
  from: UnitId;
  to: UnitId;
  /** Exact amount in agorot: this is what "I paid" saves. */
  amount: Agorot;
  /** What the screen shows. Always at least 1. */
  shekels: number;
}

export interface PaidTransfer {
  id: string;
  from: UnitId;
  to: UnitId;
  amount: Agorot;
  shekels: number;
  createdBy: string;
}

export interface SummaryRow {
  unitId: UnitId;
  shareShekels: number;
  paidShekels: number;
}

export interface SettlementReport {
  pending: PendingTransfer[];
  paid: PaidTransfer[];
  /** Nothing left to pay (transfers that round to 0 ₪ do not count). */
  isSettled: boolean;
  summary: SummaryRow[];
  totalShekels: number;
  /** The rounded rows do not add up to the rounded total: show "הסכומים מעוגלים לשקל". */
  roundingNote: boolean;
}

/**
 * Transfers still to pay, from the exact balances (they already include every
 * marked transfer). A transfer that rounds to 0 ₪ is dropped: it is not shown
 * and does not keep the event from being completed.
 */
export function pendingTransfers(balances: Pick<UnitBalance, "unitId" | "balance">[]): PendingTransfer[] {
  return minimizeTransfers(balances.map((b) => ({ unitId: b.unitId, balance: b.balance })))
    .map((t) => ({ ...t, shekels: toWholeShekels(t.amount) }))
    .filter((t) => t.shekels > 0);
}

/** Marks of the current round: made since the event was last closed. */
export function paidThisRound(transfers: MarkedTransferRow[], closedAt: string | null): PaidTransfer[] {
  if (!closedAt) return [];
  const since = Date.parse(closedAt);
  return transfers
    .filter((t) => Date.parse(t.created_at) >= since)
    .map((t) => ({
      id: t.id,
      from: t.from_unit_id,
      to: t.to_unit_id,
      amount: t.amount,
      shekels: toWholeShekels(t.amount),
      createdBy: t.created_by,
    }));
}

export function buildReport(input: {
  balances: UnitBalance[];
  transfers: MarkedTransferRow[];
  closedAt: string | null;
}): SettlementReport {
  const pending = pendingTransfers(input.balances);
  const total = input.balances.reduce((sum, b) => sum + b.paid, 0);
  const summary = input.balances.map((b) => ({
    unitId: b.unitId,
    shareShekels: toWholeShekels(b.share),
    paidShekels: toWholeShekels(b.paid),
  }));
  const totalShekels = toWholeShekels(total);
  const sumOf = (key: "shareShekels" | "paidShekels") => summary.reduce((sum, r) => sum + r[key], 0);

  return {
    pending,
    paid: paidThisRound(input.transfers, input.closedAt),
    isSettled: pending.length === 0,
    summary,
    totalShekels,
    roundingNote: sumOf("shareShekels") !== totalShekels || sumOf("paidShekels") !== totalShekels,
  };
}

const grouping = new Intl.NumberFormat("en-US");

/** 1280 -> "1,280 ₪" (whole shekels). */
export function formatWholeShekels(shekels: number): string {
  return `${grouping.format(Math.abs(shekels))} ₪`;
}
