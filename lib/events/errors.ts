import { eventMessages } from "./messages";

export interface DbErrorLike {
  code?: string;
  message?: string;
}

/** Turns a Supabase/Postgres error into a Hebrew message for the user. */
export function dbErrorMessage(error: DbErrorLike): string {
  const msg = error.message ?? "";
  if (/invalid invite link/i.test(msg)) return eventMessages.invalidInvite;
  if (/already a member/i.test(msg)) return eventMessages.alreadyMember;
  if (/only while the event is open|can change only while/i.test(msg)) {
    return /new units/i.test(msg) ? eventMessages.inviteClosed : eventMessages.eventLocked;
  }
  if (/unit is full/i.test(msg)) return eventMessages.unitFull;
  if (/connected users/i.test(msg)) return eventMessages.unitHasUsers;
  if (/at least one organizer/i.test(msg)) return eventMessages.lastOrganizer;
  if (error.code === "23503" || /foreign key/i.test(msg)) return eventMessages.unitHasExpenses;
  if (error.code === "23505" || /duplicate key|units_event_id_name_key/i.test(msg)) {
    return eventMessages.unitNameTaken;
  }
  if (error.code === "42501" || /row-level security|permission denied|insufficient/i.test(msg)) {
    return eventMessages.notAllowed;
  }
  return eventMessages.generic;
}
