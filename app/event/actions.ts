"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { ActionState } from "@/components/ui/action-form";
import { dbErrorMessage } from "@/lib/events/errors";
import { parseInviteInput } from "@/lib/events/invite";
import { eventMessages } from "@/lib/events/messages";
import {
  isSplitMethod,
  parseHeadcount,
  parseOptionalPhone,
  validateNewEvent,
  validateUnitForm,
} from "@/lib/events/validation";
import { buildUnitPatch } from "@/lib/events/unit-patch";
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

async function signedIn() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/login");
  return { supabase, userId: data.user.id };
}

const failed = (error: string): ActionState => ({ error });

// A database error: logged for the developer (visible in the `npm run dev` terminal only),
// and a Hebrew message for the user.
function dbFail(error: { code?: string; message?: string }): ActionState {
  console.error("event action failed: " + JSON.stringify({ code: error.code, message: error.message }));
  return failed(dbErrorMessage(error));
}
const invalidInput = failed(eventMessages.generic);

function refresh(eventId: string) {
  revalidatePath(`/event/${eventId}`);
  revalidatePath("/");
}

// --- Creating and joining ---------------------------------------------------

/** The home screen field for a pasted invite link: goes to the join screen. */
export async function openInvite(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const token = parseInviteInput(text(formData, "link"));
  if (!token) return failed(eventMessages.inviteLinkNotFound);
  redirect(`/join/${token}`);
}

export async function createEvent(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const input = {
    eventName: text(formData, "eventName"),
    splitMethod: text(formData, "splitMethod"),
    unitName: text(formData, "unitName"),
    headcount: text(formData, "headcount"),
  };
  const fieldErrors = validateNewEvent(input);
  if (Object.keys(fieldErrors).length > 0) return { fieldErrors, values: input };

  const { supabase } = await signedIn();
  const { data, error } = await supabase.rpc("create_event", {
    p_name: input.eventName.trim(),
    p_split_method: input.splitMethod,
    p_unit_name: input.unitName.trim(),
    p_headcount: parseHeadcount(input.headcount),
  });
  if (error || !data) return { ...dbFail(error ?? {}), values: input };

  revalidatePath("/");
  redirect(`/event/${data}`);
}

export async function joinUnit(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const token = uuid(formData, "token");
  const unitId = uuid(formData, "unitId");
  if (!token || !unitId) return invalidInput;

  const { supabase } = await signedIn();
  const { data, error } = await supabase.rpc("join_unit", { p_token: token, p_unit_id: unitId });
  if (error || !data) return dbFail(error ?? {});

  revalidatePath("/");
  redirect(`/event/${data}`);
}

export async function addUnitViaInvite(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const token = uuid(formData, "token");
  const input = { unitName: text(formData, "unitName"), headcount: text(formData, "headcount") };
  if (!token) return invalidInput;
  const fieldErrors = validateUnitForm(input);
  if (Object.keys(fieldErrors).length > 0) return { fieldErrors, values: input };

  const { supabase } = await signedIn();
  const { data: unitId, error } = await supabase.rpc("add_unit_via_invite", {
    p_token: token,
    p_name: input.unitName.trim(),
    p_headcount: parseHeadcount(input.headcount),
  });
  if (error || !unitId) return { ...dbFail(error ?? {}), values: input };

  // The new member can read the unit now, which tells us the event.
  const { data: unit } = await supabase.from("units").select("event_id").eq("id", unitId).maybeSingle();
  revalidatePath("/");
  redirect(unit ? `/event/${unit.event_id}` : "/");
}

// --- Users (payment units) inside an event ---------------------------------------

export async function addUnit(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const eventId = uuid(formData, "eventId");
  const input = {
    unitName: text(formData, "unitName"),
    headcount: text(formData, "headcount"),
    phone: text(formData, "phone"),
  };
  if (!eventId) return invalidInput;
  const fieldErrors = validateUnitForm(input);
  const phone = parseOptionalPhone(input.phone);
  if (phone === null) fieldErrors.phone = eventMessages.phoneInvalid;
  if (Object.keys(fieldErrors).length > 0) return { fieldErrors, values: input };

  const { supabase } = await signedIn();
  const { error } = await supabase.from("units").insert({
    event_id: eventId,
    name: input.unitName.trim(),
    headcount: parseHeadcount(input.headcount),
    payment_phone: phone || null,
  });
  if (error) return { ...dbFail(error), values: input };

  refresh(eventId);
  return { saved: true };
}

/** One save for all the fields of a user in the event (name, headcount, payment phone). */
export async function updateUnitDetails(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const eventId = uuid(formData, "eventId");
  const unitId = uuid(formData, "unitId");
  if (!eventId || !unitId) return invalidInput;

  // A field that was not on the form is not sent, and stays as it is.
  const sent = (key: string) => (formData.has(key) ? text(formData, key) : undefined);
  const result = buildUnitPatch({ unitName: sent("unitName"), headcount: sent("headcount"), phone: sent("phone") });
  if (!result.ok) return failed(result.error);

  const { supabase } = await signedIn();
  const { data, error } = await supabase.from("units").update(result.patch).eq("id", unitId).select("id");
  if (error) return dbFail(error);
  // Row Level Security hides rows you may not change: no row means not allowed.
  if (!data?.length) return failed(eventMessages.notAllowed);

  refresh(eventId);
  return { saved: true };
}

export async function deleteUnit(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const eventId = uuid(formData, "eventId");
  const unitId = uuid(formData, "unitId");
  if (!eventId || !unitId) return invalidInput;

  const { supabase } = await signedIn();
  const { data, error } = await supabase.from("units").delete().eq("id", unitId).select("id");
  if (error) return dbFail(error);
  if (!data?.length) return failed(eventMessages.notAllowed);

  refresh(eventId);
  return { saved: true };
}

// --- Leaving and removing ------------------------------------------------------------

/** A user leaves their own place in the event. */
export async function leaveUnit(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const eventId = uuid(formData, "eventId");
  if (!eventId) return invalidInput;

  const { supabase, userId } = await signedIn();
  const { data, error } = await supabase
    .from("unit_members")
    .delete()
    .eq("event_id", eventId)
    .eq("user_id", userId)
    .select("user_id");
  if (error) return dbFail(error);
  if (!data?.length) return failed(eventMessages.notAllowed);

  revalidatePath("/");
  // A user who is not an organizer no longer sees the event, so go home.
  const { data: stillVisible } = await supabase.from("events").select("id").eq("id", eventId).maybeSingle();
  if (!stillVisible) redirect("/");
  refresh(eventId);
  return { saved: true };
}

/** An organizer removes a user from the event. */
export async function removeMember(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const eventId = uuid(formData, "eventId");
  const memberId = uuid(formData, "memberId");
  if (!eventId || !memberId) return invalidInput;

  const { supabase } = await signedIn();
  const { data, error } = await supabase
    .from("unit_members")
    .delete()
    .eq("event_id", eventId)
    .eq("user_id", memberId)
    .select("user_id");
  if (error) return dbFail(error);
  if (!data?.length) return failed(eventMessages.notAllowed);

  refresh(eventId);
  return { saved: true };
}

// --- Event settings -------------------------------------------------------------------

export async function setSplitMethod(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const eventId = uuid(formData, "eventId");
  const method = text(formData, "splitMethod");
  if (!eventId || !isSplitMethod(method)) return invalidInput;

  const { supabase } = await signedIn();
  const { data, error } = await supabase
    .from("events")
    .update({ split_method: method })
    .eq("id", eventId)
    .select("id");
  if (error) return dbFail(error);
  if (!data?.length) return failed(eventMessages.notAllowed);

  refresh(eventId);
  return { saved: true };
}

export async function appointOrganizer(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const eventId = uuid(formData, "eventId");
  const memberId = uuid(formData, "memberId");
  if (!eventId || !memberId) return invalidInput;

  const { supabase } = await signedIn();
  const { error } = await supabase.from("event_organizers").insert({ event_id: eventId, user_id: memberId });
  if (error) return dbFail(error);

  refresh(eventId);
  return { saved: true };
}

/** Appoints the other user as organizer and steps down. */
export async function handOverOrganizer(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const eventId = uuid(formData, "eventId");
  const memberId = uuid(formData, "memberId");
  if (!eventId || !memberId) return invalidInput;

  const { supabase, userId } = await signedIn();
  const { error: appointError } = await supabase
    .from("event_organizers")
    .upsert({ event_id: eventId, user_id: memberId }, { onConflict: "event_id,user_id", ignoreDuplicates: true });
  if (appointError) return dbFail(appointError);

  const { error } = await supabase
    .from("event_organizers")
    .delete()
    .eq("event_id", eventId)
    .eq("user_id", userId);
  if (error) return dbFail(error);

  refresh(eventId);
  return { saved: true };
}

/** A new invite link; the old one stops working. */
export async function rotateInvite(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const eventId = uuid(formData, "eventId");
  if (!eventId) return invalidInput;

  const { supabase } = await signedIn();
  const { error } = await supabase.rpc("rotate_invite_token", { p_event_id: eventId });
  if (error) return dbFail(error);

  refresh(eventId);
  return { saved: true };
}
