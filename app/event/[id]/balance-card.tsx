import { StatusPill } from "@/components/ui/status-pill";
import type { UnitBalance } from "@/lib/calc";
import type { EventDetails } from "@/lib/events/queries";
import { describeBalance, formatShekels } from "@/lib/expenses/format";
import { expenseMessages } from "@/lib/expenses/messages";

/** Top of the event screen: my unit's balance and the event's total, as in docs/design/event.png. */
export function BalanceCard({
  event,
  balances,
  total,
}: {
  event: EventDetails;
  balances: UnitBalance[] | null;
  total: number;
}) {
  const myUnit = event.units.find((u) => u.id === event.myUnitId);
  const mine = balances?.find((b) => b.unitId === event.myUnitId);

  return (
    <section className="flex flex-col gap-2 rounded-[20px] bg-white p-5">
      <div className="flex items-center justify-between gap-3">
        <p className="min-w-0 truncate text-sm text-ink-soft">{myUnit ? myUnit.name : event.isOrganizer ? "מארגן" : ""}</p>
        <StatusPill status={event.status} />
      </div>
      {myUnit && mine && <p className="text-3xl font-bold text-ink">{describeBalance(mine.balance).text}</p>}
      {myUnit && !balances && <p className="text-sm text-danger">{expenseMessages.balancesUnavailable}</p>}
      <p className={myUnit ? "text-sm text-ink-soft" : "text-2xl font-bold text-ink"}>
        סה״כ הוצאות באירוע: {formatShekels(total)}
      </p>
    </section>
  );
}
