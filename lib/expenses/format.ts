// How amounts, days and balances are shown on screen.
import type { Agorot, SplitMethod } from "@/lib/calc";

const grouping = new Intl.NumberFormat("en-US");

/** 120000 -> "1,200 ₪"; 3333 -> "33.33 ₪"; 250 -> "2.50 ₪". Always the absolute value. */
export function formatShekels(agorot: Agorot): string {
  const abs = Math.abs(agorot);
  const whole = grouping.format(Math.floor(abs / 100));
  const rest = abs % 100;
  return rest === 0 ? `${whole} ₪` : `${whole}.${String(rest).padStart(2, "0")} ₪`;
}

export type BalanceKind = "owes" | "owed" | "even";

/** A unit's balance in words. Positive: owed money. Negative: owes. */
export function describeBalance(balance: Agorot): { kind: BalanceKind; text: string } {
  if (balance < 0) return { kind: "owes", text: `חייב ${formatShekels(balance)}` };
  if (balance > 0) return { kind: "owed", text: `מגיע לו ${formatShekels(balance)}` };
  return { kind: "even", text: "מאוזן" };
}

const WEEKDAYS = ["ראשון", "שני", "שלישי", "רביעי", "חמישי", "שישי", "שבת"];

/** "2026-12-04" -> "שישי · 4.12". */
export function dayLabel(day: string): string {
  const [y, m, d] = day.split("-").map(Number);
  const weekday = WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
  return `${weekday} · ${d}.${m}`;
}

export interface DayGroup<T> {
  day: string;
  label: string;
  total: Agorot;
  items: T[];
}

/** Expenses grouped by day, oldest day first; inside a day, in the order they were entered. */
export function groupByDay<T extends { expense_date: string; created_at: string; amount: number }>(
  expenses: T[],
): DayGroup<T>[] {
  const sorted = [...expenses].sort(
    (a, b) => a.expense_date.localeCompare(b.expense_date) || a.created_at.localeCompare(b.created_at),
  );
  const groups: DayGroup<T>[] = [];
  for (const e of sorted) {
    let group = groups.at(-1);
    if (!group || group.day !== e.expense_date) {
      group = { day: e.expense_date, label: dayLabel(e.expense_date), total: 0, items: [] };
      groups.push(group);
    }
    group.items.push(e);
    group.total += e.amount;
  }
  return groups;
}

/** "א", "א וב", "א, ב וג" */
export function joinNames(names: string[]): string {
  if (names.length <= 1) return names[0] ?? "";
  return `${names.slice(0, -1).join(", ")} ו${names.at(-1)}`;
}

/**
 * Who takes part, in a few words: "כולם", "4 נפשות" (when some headcounts were lowered,
 * in the by-headcount method), the names (up to 3), or "N משתמשים".
 */
export function participantsSummary(
  participants: { unit_id: string; headcount_override: number | null }[],
  units: { id: string; name: string; headcount: number }[],
  splitMethod: SplitMethod,
): string {
  const byId = new Map(units.map((u) => [u.id, u]));
  const known = participants.filter((p) => byId.has(p.unit_id));
  const lowered = known.some((p) => p.headcount_override !== null && p.headcount_override < byId.get(p.unit_id)!.headcount);

  if (splitMethod === "byHeadcount" && lowered) {
    const people = known.reduce((sum, p) => sum + (p.headcount_override ?? byId.get(p.unit_id)!.headcount), 0);
    return people === 1 ? "נפש אחת" : `${people} נפשות`;
  }
  if (known.length === units.length && units.length > 1) return "כולם";
  if (known.length <= 3) {
    const order = new Map(units.map((u, i) => [u.id, i]));
    return joinNames(
      [...known].sort((a, b) => order.get(a.unit_id)! - order.get(b.unit_id)!).map((p) => byId.get(p.unit_id)!.name),
    );
  }
  return `${known.length} משתמשים`;
}
