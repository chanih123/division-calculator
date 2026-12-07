import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { expensePermissions } from "@/lib/expenses/permissions";
import { getExpense } from "@/lib/expenses/queries";
import { agorotToInput } from "@/lib/expenses/validation";
import { ExpenseForm } from "../../expense-form";
import { ExpenseScreen, loadEvent } from "../../shared";

export const metadata: Metadata = { title: "עריכת הוצאה | מחשבון חלוקה" };

export default function EditExpensePage({ params }: PageProps<"/event/[id]/expense/[expenseId]/edit">) {
  return (
    <Suspense fallback={<main className="flex-1" aria-busy="true" />}>
      <EditExpense params={params} />
    </Suspense>
  );
}

async function EditExpense({ params }: { params: PageProps<"/event/[id]/expense/[expenseId]/edit">["params"] }) {
  const { id, expenseId } = await params;
  const { supabase, event } = await loadEvent(id, expenseId);
  const details = await getExpense(supabase, id, expenseId);
  if (!details) notFound();
  const { expense, participants, receiptUrl } = details;

  const detailsHref = `/event/${id}/expense/${expenseId}`;
  const perms = expensePermissions(
    { userId: event.myUserId, isOrganizer: event.isOrganizer, status: event.status },
    { createdBy: expense.created_by },
  );
  if (!perms.edit) redirect(detailsHref);

  const headcountOf = new Map(event.units.map((u) => [u.id, u.headcount]));
  return (
    <ExpenseScreen title="עריכת הוצאה" closeHref={detailsHref}>
      <ExpenseForm
        eventId={event.id}
        expenseId={expense.id}
        splitMethod={event.splitMethod}
        units={event.units.map((u) => ({ id: u.id, name: u.name, headcount: u.headcount }))}
        myUnitId={event.myUnitId}
        initial={{
          amount: agorotToInput(expense.amount),
          description: expense.description ?? "",
          paidBy: expense.paid_by_unit_id,
          date: expense.expense_date,
          participants: Object.fromEntries(
            participants.map((p) => [p.unit_id, p.headcount_override ?? headcountOf.get(p.unit_id) ?? 1]),
          ),
          receiptPath: expense.receipt_path,
          receiptUrl,
        }}
      />
    </ExpenseScreen>
  );
}
