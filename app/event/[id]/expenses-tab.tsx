import Link from "next/link";
import { PlusIcon } from "@/components/ui/icons";
import type { EventDetails } from "@/lib/events/queries";
import { formatShekels, groupByDay, participantsSummary } from "@/lib/expenses/format";
import { expensePermissions } from "@/lib/expenses/permissions";
import type { EventExpenses } from "@/lib/expenses/queries";
import { ExpenseIcon } from "./expense-icon";

/** All expenses, grouped by day with the day's total, as in docs/design/event.png. */
export function ExpensesTab({ event, data }: { event: EventDetails; data: EventExpenses }) {
  const perms = expensePermissions({ userId: event.myUserId, isOrganizer: event.isOrganizer, status: event.status });
  const units = event.units.map((u) => ({ id: u.id, name: u.name, headcount: u.headcount }));
  const unitName = new Map(units.map((u) => [u.id, u.name]));
  const groups = groupByDay(data.expenses);

  return (
    <div className="flex flex-1 flex-col gap-4">
      {groups.length === 0 && (
        <p className="rounded-[20px] bg-white p-5 text-center text-sm text-ink-soft">
          {perms.add ? "עוד אין הוצאות. אפשר להוסיף את הראשונה." : "אין הוצאות באירוע."}
        </p>
      )}

      {groups.map((group) => (
        <section key={group.day} aria-label={group.label} className="flex flex-col gap-2.5">
          <div className="flex items-baseline justify-between px-1">
            <h2 className="text-base font-bold text-ink-soft">{group.label}</h2>
            <p className="text-sm text-ink-soft">{formatShekels(group.total)}</p>
          </div>
          <ul className="flex flex-col gap-2.5">
            {group.items.map((e) => (
              <li key={e.id}>
                <Link
                  href={`/event/${event.id}/expense/${e.id}`}
                  className="flex items-center gap-4 rounded-[16px] bg-white p-4"
                >
                  <ExpenseIcon description={e.description} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-base font-medium text-ink">{e.description || "הוצאה"}</p>
                    <p className="truncate text-sm text-ink-soft">
                      שילם {unitName.get(e.paid_by_unit_id) ?? ""} ·{" "}
                      {participantsSummary(
                        data.participants.filter((p) => p.expense_id === e.id),
                        units,
                        event.splitMethod,
                      )}
                    </p>
                  </div>
                  <p className="shrink-0 text-lg font-bold text-ink">{formatShekels(e.amount)}</p>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}

      {perms.add && (
        <Link
          href={`/event/${event.id}/expense/new`}
          className="mt-auto flex h-[54px] items-center justify-center gap-2 rounded-2xl bg-primary text-base font-bold text-on-primary"
        >
          <PlusIcon />
          הוספת הוצאה
        </Link>
      )}
    </div>
  );
}
