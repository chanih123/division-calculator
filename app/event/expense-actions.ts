"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { ActionState } from "@/components/ui/action-form";
import { eventMessages } from "@/lib/events/messages";
import { expenseDbErrorMessage } from "@/lib/expenses/errors";
import { expenseMessages } from "@/lib/expenses/messages";
import { isReceiptPathFor, validateExpenseForm, type ExpenseFormInput } from "@/lib/expenses/validation";
import { removeReceipts } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function text(formData: FormData, key: string): string {
  const v = formData.get(key);
  return typeof v === "string" ? v : "";
}

function uuid(formData: FormData, key: string): string | null {
  const v = text(formData, key);
  return UUID.test(v) ? v : null;
}

function parseParticipants(json: string): ExpenseFormInput["participants"] {
  try {
    const value: unknown = JSON.parse(json);
    if (!Array.isArray(value)) return [];
    return value
      .filter((p): p is { unitId: string; headcount: number } => typeof p?.unitId === "string" && typeof p?.headcount === "number")
      .map((p) => ({ unitId: p.unitId, headcount: p.headcount }));
  } catch {
    return [];
  }
}

function dbFail(error: { code?: string; message?: string }): ActionState {
  console.error("expense action failed: " + JSON.stringify({ code: error.code, message: error.message }));
  return { error: expenseDbErrorMessage(error) };
}

/** A photo uploaded for this save that did not end up on an expense. The user uploaded it, so may delete it. */
async function discardUpload(supabase: SupabaseClient, path: string | null) {
  if (!path) return;
  const { error } = await supabase.storage.from("receipts").remove([path]);
  if (error) console.error("discarding an unused receipt failed: " + JSON.stringify({ message: error.message }));
}

/**
 * Adds or edits an expense. The photo, if any, was already uploaded by the browser;
 * this gets its path. On success: back to the expenses list (new) or the expense (edit).
 */
export async function saveExpense(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const eventId = uuid(formData, "eventId");
  const expenseIdText = text(formData, "expenseId");
  const expenseId = expenseIdText ? uuid(formData, "expenseId") : null;
  if (!eventId || (expenseIdText && !expenseId)) return { error: eventMessages.generic };

  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect("/login");

  const receiptPath = text(formData, "receiptPath");
  if (receiptPath && !isReceiptPathFor(eventId, receiptPath)) return { error: eventMessages.generic };

  // The photo the expense had before, read as the user (RLS).
  let oldReceipt: string | null = null;
  if (expenseId) {
    const { data: existing } = await supabase
      .from("expenses")
      .select("receipt_path")
      .eq("id", expenseId)
      .eq("event_id", eventId)
      .maybeSingle();
    if (!existing) return { error: expenseMessages.notFound };
    oldReceipt = existing.receipt_path;
  }
  // A path that is new in this save: it must not belong to any other expense.
  const newUpload = receiptPath && receiptPath !== oldReceipt ? receiptPath : null;
  if (newUpload) {
    const { data: taken } = await supabase.from("expenses").select("id").eq("receipt_path", newUpload).limit(1);
    if (taken?.length) return { error: eventMessages.generic };
  }

  const { data: units } = await supabase
    .from("units")
    .select("id, name, headcount")
    .eq("event_id", eventId);
  const checked = validateExpenseForm(
    {
      amount: text(formData, "amount"),
      description: text(formData, "description"),
      paidBy: text(formData, "paidBy"),
      date: text(formData, "date"),
      participants: parseParticipants(text(formData, "participants")),
    },
    units ?? [],
  );
  if (!checked.ok) {
    await discardUpload(supabase, newUpload);
    return { fieldErrors: checked.errors };
  }
  const v = checked.value;

  const { data: savedId, error } = await supabase.rpc("save_expense", {
    p_expense_id: expenseId,
    p_event_id: eventId,
    p_amount: v.amount,
    p_paid_by_unit_id: v.paidBy,
    p_description: v.description,
    p_expense_date: v.date,
    p_receipt_path: receiptPath || null,
    p_participants: v.participants.map((p) => ({ unit_id: p.unitId, headcount_override: p.headcountOverride })),
  });
  if (error || !savedId) {
    await discardUpload(supabase, newUpload);
    return dbFail(error ?? {});
  }

  // The old photo was replaced or removed: delete the file, so it does not stay in Storage.
  if (oldReceipt && oldReceipt !== receiptPath) await removeReceipts(eventId, [oldReceipt], supabase);

  revalidatePath(`/event/${eventId}`, "layout");
  revalidatePath("/");
  redirect(expenseId ? `/event/${eventId}/expense/${expenseId}` : `/event/${eventId}?tab=expenses`);
}

/** Deletes an expense (the author or an organizer, while open) and its receipt photo. */
export async function deleteExpense(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const eventId = uuid(formData, "eventId");
  const expenseId = uuid(formData, "expenseId");
  if (!eventId || !expenseId) return { error: eventMessages.generic };

  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect("/login");

  const { data, error } = await supabase
    .from("expenses")
    .delete()
    .eq("id", expenseId)
    .eq("event_id", eventId)
    .select("receipt_path");
  if (error) return dbFail(error);
  if (!data?.length) return { error: eventMessages.notAllowed };

  const receipt = data[0].receipt_path as string | null;
  if (receipt) await removeReceipts(eventId, [receipt], supabase);

  revalidatePath(`/event/${eventId}`, "layout");
  revalidatePath("/");
  redirect(`/event/${eventId}?tab=expenses`);
}
