import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { expensePermissions } from "@/lib/expenses/permissions";
import { todayInIsrael } from "@/lib/expenses/validation";
import { ExpenseForm } from "../expense-form";
import { ExpenseScreen, loadEvent } from "../shared";

export const metadata: Metadata = { title: "הוספת הוצאה | מחשבון חלוקה" };

export default function NewExpensePage({ params }: PageProps<"/event/[id]/expense/new">) {
  return (
    <Suspense fallback={<main className="flex-1" aria-busy="true" />}>
      <NewExpense params={params} />
    </Suspense>
  );
}

async function NewExpense({ params }: { params: PageProps<"/event/[id]/expense/new">["params"] }) {
  const { id } = await params;
  const { event } = await loadEvent(id);
  const listHref = `/event/${id}?tab=expenses`;
  const perms = expensePermissions({ userId: event.myUserId, isOrganizer: event.isOrganizer, status: event.status });
  if (!perms.add) redirect(listHref);

  return (
    <ExpenseScreen title="הוספת הוצאה" closeHref={listHref}>
      <ExpenseForm
        eventId={event.id}
        splitMethod={event.splitMethod}
        units={event.units.map((u) => ({ id: u.id, name: u.name, headcount: u.headcount }))}
        myUnitId={event.myUnitId}
        initial={{
          amount: "",
          description: "",
          paidBy: event.myUnitId ?? event.units[0]?.id ?? "",
          date: todayInIsrael(),
          participants: Object.fromEntries(event.units.map((u) => [u.id, u.headcount])),
          receiptPath: null,
          receiptUrl: null,
        }}
      />
    </ExpenseScreen>
  );
}
