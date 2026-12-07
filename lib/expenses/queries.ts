import type { SupabaseClient } from "@supabase/supabase-js";
import type { ExpenseRow, MarkedTransferRow, ParticipantRow } from "./types";

const EXPENSE_COLUMNS = "id, amount, paid_by_unit_id, description, expense_date, receipt_path, created_by, created_at";

export interface EventExpenses {
  expenses: ExpenseRow[];
  participants: ParticipantRow[];
  transfers: MarkedTransferRow[];
}

/** All expenses of the event, their participants, and marked transfers (read as the user, through RLS). */
export async function getEventExpenses(supabase: SupabaseClient, eventId: string): Promise<EventExpenses> {
  const [{ data: expenses }, { data: participants }, { data: transfers }] = await Promise.all([
    supabase.from("expenses").select(EXPENSE_COLUMNS).eq("event_id", eventId),
    supabase.from("expense_participants").select("expense_id, unit_id, headcount_override").eq("event_id", eventId),
    supabase
      .from("transfers")
      .select("id, from_unit_id, to_unit_id, amount, created_by, created_at")
      .eq("event_id", eventId)
      .order("created_at"),
  ]);
  return {
    expenses: (expenses ?? []) as ExpenseRow[],
    participants: (participants ?? []) as ParticipantRow[],
    transfers: (transfers ?? []) as MarkedTransferRow[],
  };
}

export interface ExpenseDetails {
  expense: ExpenseRow;
  participants: ParticipantRow[];
  createdByName: string;
  /** A link to the receipt photo that works for one hour, or null. */
  receiptUrl: string | null;
}

/** One expense, or null if it does not exist in this event or the user cannot see it. */
export async function getExpense(
  supabase: SupabaseClient,
  eventId: string,
  expenseId: string,
): Promise<ExpenseDetails | null> {
  const { data: expense } = await supabase
    .from("expenses")
    .select(EXPENSE_COLUMNS)
    .eq("id", expenseId)
    .eq("event_id", eventId)
    .maybeSingle();
  if (!expense) return null;

  const [{ data: participants }, { data: author }, signed] = await Promise.all([
    supabase.from("expense_participants").select("expense_id, unit_id, headcount_override").eq("expense_id", expenseId),
    supabase.from("profiles").select("display_name").eq("id", expense.created_by).maybeSingle(),
    expense.receipt_path
      ? supabase.storage.from("receipts").createSignedUrl(expense.receipt_path, 60 * 60)
      : Promise.resolve(null),
  ]);

  return {
    expense: expense as ExpenseRow,
    participants: (participants ?? []) as ParticipantRow[],
    createdByName: (author?.display_name as string | undefined) ?? "",
    receiptUrl: signed?.data?.signedUrl ?? null,
  };
}
