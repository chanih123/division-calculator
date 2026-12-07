import type { UnitBalance } from "@/lib/calc";
import type { EventDetails } from "@/lib/events/queries";
import { describeBalance, formatShekels, type BalanceKind } from "@/lib/expenses/format";
import { expenseMessages } from "@/lib/expenses/messages";

const kindStyle: Record<BalanceKind, string> = {
  owes: "text-ink",
  owed: "text-done-text",
  even: "text-ink-soft",
};

/** Every unit's current balance, under the event's current split method. */
export function BalancesTab({ event, balances }: { event: EventDetails; balances: UnitBalance[] | null }) {
  if (!balances) {
    return <p className="rounded-[20px] bg-white p-5 text-center text-sm text-danger">{expenseMessages.balancesUnavailable}</p>;
  }
  const byUnit = new Map(balances.map((b) => [b.unitId, b]));

  return (
    <div className="flex flex-col gap-2.5">
      <ul className="flex flex-col gap-2.5">
        {event.units.map((unit) => {
          const b = byUnit.get(unit.id);
          if (!b) return null;
          const { kind, text } = describeBalance(b.balance);
          return (
            <li key={unit.id} className="flex items-center justify-between gap-3 rounded-[16px] bg-white p-4">
              <div className="min-w-0">
                <p className="truncate text-base font-medium text-ink">
                  {unit.name}
                  {unit.id === event.myUnitId && <span className="text-ink-soft"> (אני)</span>}
                </p>
                <p className="text-sm text-ink-soft">
                  שילם {formatShekels(b.paid)} · חלקו {formatShekels(b.share)}
                </p>
              </div>
              <p className={`shrink-0 text-base font-bold ${kindStyle[kind]}`}>{text}</p>
            </li>
          );
        })}
      </ul>
      <p className="px-1 text-sm text-ink-soft">
        היתרות מתעדכנות עם כל הוצאה. ההתחשבנות הסופית תיעשה בסגירת האירוע.
      </p>
    </div>
  );
}
