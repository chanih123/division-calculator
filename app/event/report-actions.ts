"use server";

import type { SupabaseClient } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { ActionState } from "@/components/ui/action-form";
import { eventMessages } from "@/lib/events/messages";
import { settlementErrorMessage } from "@/lib/settlement/messages";
import { getSettlementState } from "@/lib/settlement/queries";
import { createClient } from "@/lib/supabase/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function uuid(formData: FormData, key: string): string | null {
  const v = formData.get(key);
  return typeof v === "string" && UUID.test(v) ? v : null;
}

async function signedIn() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/login");
  return { supabase, userId: data.user.id };
}

function fail(error: { code?: string; message?: string }): ActionState {
  console.error("settlement action failed: " + JSON.stringify({ code: error.code, message: error.message }));
  return { error: settlementErrorMessage(error) };
}

const invalidInput: ActionState = { error: eventMessages.generic };

function refresh(eventId: string) {
  revalidatePath(`/event/${eventId}`);
  revalidatePath(`/event/${eventId}/report`);
  revalidatePath("/");
}

/**
 * Closed with nothing left to pay -> completed. Reads the latest state, so the
 * version passed to complete_event() matches what was calculated.
 */
async function completeIfSettled(supabase: SupabaseClient, eventId: string, userId: string): Promise<void> {
  const state = await getSettlementState(supabase, eventId, userId);
  if (!state || state.event.status !== "closed" || !state.report?.isSettled) return;
  const { error } = await supabase.rpc("complete_event", {
    p_event_id: eventId,
    p_expected_version: state.event.settlementVersion,
  });
  // Someone changed something at the same moment: the next action completes it.
  if (error) console.error("complete_event failed: " + JSON.stringify({ code: error.code, message: error.message }));
}

/** Organizer: close the event and go to the report. */
export async function closeEvent(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const eventId = uuid(formData, "eventId");
  if (!eventId) return invalidInput;
  const { supabase, userId } = await signedIn();

  const { data, error } = await supabase
    .from("events")
    .update({ status: "closed" })
    .eq("id", eventId)
    .eq("status", "open")
    .select("id");
  if (error) return fail(error);
  if (!data?.length) return { error: eventMessages.notAllowed };

  await completeIfSettled(supabase, eventId, userId);
  refresh(eventId);
  redirect(`/event/${eventId}/report`);
}

/** Organizer: reopen a closed or completed event. Marked transfers are kept. */
export async function reopenEvent(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const eventId = uuid(formData, "eventId");
  if (!eventId) return invalidInput;
  const { supabase } = await signedIn();

  const { data, error } = await supabase
    .from("events")
    .update({ status: "open" })
    .eq("id", eventId)
    .in("status", ["closed", "completed"])
    .select("id");
  if (error) return fail(error);
  if (!data?.length) return { error: eventMessages.notAllowed };

  refresh(eventId);
  redirect(`/event/${eventId}`);
}

/**
 * "I paid". The browser only says which transfer (from, to and the shekels it showed);
 * the amount saved is the exact one (agorot) the server calculates now. mark_transfer()
 * saves it only if nothing changed since this calculation (no double marking).
 */
export async function markTransfer(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const eventId = uuid(formData, "eventId");
  const from = uuid(formData, "from");
  const to = uuid(formData, "to");
  const shownShekels = Number(formData.get("shekels"));
  if (!eventId || !from || !to || !Number.isSafeInteger(shownShekels)) return invalidInput;
  const { supabase, userId } = await signedIn();

  const state = await getSettlementState(supabase, eventId, userId);
  if (!state?.report) return invalidInput;
  const pending = state.report.pending.find((t) => t.from === from && t.to === to && t.shekels === shownShekels);
  if (!pending) return fail({ message: "settlement changed" });

  const { error } = await supabase.rpc("mark_transfer", {
    p_event_id: eventId,
    p_from_unit_id: pending.from,
    p_to_unit_id: pending.to,
    p_amount: pending.amount,
    p_expected_version: state.event.settlementVersion,
  });
  if (error) return fail(error);

  await completeIfSettled(supabase, eventId, userId);
  refresh(eventId);
  return {};
}

/** Cancel a mark made by mistake. A completed event goes back to closed (in the database). */
export async function unmarkTransfer(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const eventId = uuid(formData, "eventId");
  const transferId = uuid(formData, "transferId");
  if (!eventId || !transferId) return invalidInput;
  const { supabase } = await signedIn();

  const { error } = await supabase.rpc("unmark_transfer", { p_transfer_id: transferId });
  if (error) return fail(error);

  refresh(eventId);
  return {};
}
