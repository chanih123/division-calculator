import type { BalanceEntry, SettlementTransfer } from "./types";

const AGOROT_PER_SHEKEL = 100;

function assertZeroSum(balances: BalanceEntry[]): void {
  let sum = 0;
  for (const b of balances) {
    if (!Number.isSafeInteger(b.balance)) {
      throw new Error(`balance must be an integer, got ${b.balance}`);
    }
    sum += b.balance;
  }
  if (sum !== 0) {
    throw new Error(`balances must sum to 0, got ${sum}`);
  }
}

/**
 * Returns transfers that bring every balance to exactly 0.
 * Greedy: the largest debtor pays the largest creditor the smaller of the
 * two amounts. Every step zeroes at least one unit, so there are at most
 * (number of units - 1) transfers. Ties go to the earlier unit in the input.
 */
export function minimizeTransfers(
  balances: BalanceEntry[],
): SettlementTransfer[] {
  assertZeroSum(balances);
  const remaining = balances.map((b) => ({ ...b }));
  const transfers: SettlementTransfer[] = [];

  for (;;) {
    let debtor: BalanceEntry | undefined;
    let creditor: BalanceEntry | undefined;
    for (const b of remaining) {
      if (b.balance < 0 && (!debtor || b.balance < debtor.balance)) debtor = b;
      if (b.balance > 0 && (!creditor || b.balance > creditor.balance)) {
        creditor = b;
      }
    }
    if (!debtor || !creditor) break;

    const amount = Math.min(-debtor.balance, creditor.balance);
    transfers.push({ from: debtor.unitId, to: creditor.unitId, amount });
    debtor.balance += amount;
    creditor.balance -= amount;
  }
  return transfers;
}

/**
 * Rounds balances to whole shekels (multiples of 100 agorot) while keeping
 * their sum exactly 0: every balance is rounded down, then the missing
 * shekels go one each to the largest remainders. Ties go to the earlier unit.
 * Each result is less than one shekel away from the original.
 */
export function roundBalancesToShekels(
  balances: BalanceEntry[],
): BalanceEntry[] {
  assertZeroSum(balances);
  const floors = balances.map((b) =>
    Math.floor(b.balance / AGOROT_PER_SHEKEL),
  );
  const remainders = balances.map(
    (b, i) => b.balance - floors[i] * AGOROT_PER_SHEKEL,
  );

  let missing = -floors.reduce((sum, f) => sum + f, 0);
  const order = balances
    .map((_, i) => i)
    .sort((a, b) => remainders[b] - remainders[a] || a - b);
  for (const i of order) {
    if (missing === 0) break;
    floors[i] += 1;
    missing -= 1;
  }

  return balances.map((b, i) => ({
    unitId: b.unitId,
    balance: floors[i] * AGOROT_PER_SHEKEL,
  }));
}

/**
 * The settlement report: transfers in whole shekels (amounts in agorot,
 * always multiples of 100) that zero all balances. Differences of less
 * than a shekel are absorbed by the rounding.
 */
export function settle(balances: BalanceEntry[]): SettlementTransfer[] {
  return minimizeTransfers(roundBalancesToShekels(balances));
}
