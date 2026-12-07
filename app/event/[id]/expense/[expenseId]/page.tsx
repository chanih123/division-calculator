import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ConfirmButton } from "@/components/ui/action-form";
import { BackLink } from "@/components/ui/page-header";
import { expenseMessages } from "@/lib/expenses/messages";
import { dayLabel, formatShekels } from "@/lib/expenses/format";
import { expensePermissions } from "@/lib/expenses/permissions";
import { getExpense } from "@/lib/expenses/queries";
import { expenseShares } from "@/lib/expenses/to-calc";
import { deleteExpense } from "../../../expense-actions";
import { ExpenseIcon } from "../../expense-icon";
import { loadEvent } from "../shared";

export const metadata: Metadata = { title: "הוצאה | מחשבון חלוקה" };

export default function ExpensePage({ params }: PageProps<"/event/[id]/expense/[expenseId]">) {
  return (
    <Suspense fallback={<main className="flex-1" aria-busy="true" />}>
      <ExpenseDetailsScreen params={params} />
    </Suspense>
  );
}

async function ExpenseDetailsScreen({ params }: { params: PageProps<"/event/[id]/expense/[expenseId]">["params"] }) {
  const { id, expenseId } = await params;
  const { supabase, event } = await loadEvent(id, expenseId);
  const details = await getExpense(supabase, id, expenseId);
  if (!details) notFound();
  const { expense, participants, createdByName, receiptUrl } = details;

  const perms = expensePermissions(
    { userId: event.myUserId, isOrganizer: event.isOrganizer, status: event.status },
    { createdBy: expense.created_by },
  );
  const units = event.units.map((u) => ({ id: u.id, name: u.name, headcount: u.headcount }));
  const shares = expenseShares(expense, participants, units, event.splitMethod);
  const unitName = new Map(units.map((u) => [u.id, u.name]));
  const taking = units
    .map((u) => ({ unit: u, row: participants.find((p) => p.unit_id === u.id) }))
    .filter((x) => x.row);
  const byHeadcount = event.splitMethod === "byHeadcount";

  return (
    <main className="mx-auto flex w-full max-w-[640px] flex-1 flex-col gap-4 px-5 py-6">
      <header className="flex items-center gap-3">
        <BackLink href={`/event/${id}?tab=expenses`} />
        <h1 className="min-w-0 flex-1 truncate text-2xl font-bold text-ink">{expense.description || "הוצאה"}</h1>
      </header>

      <section className="flex flex-col gap-4 rounded-[20px] bg-white p-5">
        <div className="flex items-center gap-4">
          <ExpenseIcon description={expense.description} />
          <p className="text-4xl font-bold text-ink">{formatShekels(expense.amount)}</p>
        </div>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
          <dt className="text-ink-soft">יום</dt>
          <dd className="text-ink">{dayLabel(expense.expense_date)}</dd>
          <dt className="text-ink-soft">מי שילם</dt>
          <dd className="text-ink">{unitName.get(expense.paid_by_unit_id) ?? ""}</dd>
          <dt className="text-ink-soft">הוזן על ידי</dt>
          <dd className="text-ink">{createdByName}</dd>
        </dl>
      </section>

      <section aria-labelledby="participants-title" className="flex flex-col rounded-[20px] bg-white px-5 pb-2 pt-5">
        <h2 id="participants-title" className="border-b border-divider pb-3 text-base font-bold text-ink">
          מי משתתף
        </h2>
        <ul>
          {taking.map(({ unit, row }) => (
            <li
              key={unit.id}
              className="flex min-h-14 items-center justify-between gap-3 border-b border-divider last:border-b-0"
            >
              <div className="min-w-0">
                <p className="truncate text-base text-ink">{unit.name}</p>
                {byHeadcount && (
                  <p className="text-sm text-ink-soft">
                    {row!.headcount_override ?? unit.headcount} מתוך {unit.headcount} נפשות
                  </p>
                )}
              </div>
              {shares && <p className="shrink-0 text-base font-medium text-ink">{formatShekels(shares.get(unit.id) ?? 0)}</p>}
            </li>
          ))}
        </ul>
        {!shares && <p className="pb-3 text-sm text-danger">{expenseMessages.balancesUnavailable}</p>}
      </section>

      {receiptUrl && (
        <section className="flex flex-col gap-2 rounded-[20px] bg-white p-4">
          <h2 className="text-base font-bold text-ink">קבלה</h2>
          <a href={receiptUrl} target="_blank" rel="noreferrer" aria-label="פתיחת תמונת הקבלה בגודל מלא">
            {/* A signed link to a private file: next/image cannot optimize it. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={receiptUrl} alt="תמונת הקבלה" className="max-h-[480px] w-full rounded-xl object-contain" />
          </a>
        </section>
      )}

      {(perms.edit || perms.delete) && (
        <div className="mt-auto flex flex-col gap-3">
          {perms.edit && (
            <Link
              href={`/event/${id}/expense/${expenseId}/edit`}
              className="flex h-[54px] items-center justify-center rounded-2xl bg-primary text-base font-bold text-on-primary"
            >
              עריכה
            </Link>
          )}
          {perms.delete && (
            <ConfirmButton
              action={deleteExpense}
              hidden={{ eventId: id, expenseId }}
              label="מחיקת ההוצאה"
              message={`למחוק את ההוצאה "${expense.description || formatShekels(expense.amount)}"? אי אפשר לבטל את זה.`}
              confirmText="מחיקה"
              danger
            />
          )}
        </div>
      )}
      {event.status !== "open" && <p className="text-center text-sm text-ink-soft">{expenseMessages.eventNotOpen}</p>}
    </main>
  );
}
