import { dbErrorMessage, type DbErrorLike } from "@/lib/events/errors";
import { eventMessages } from "@/lib/events/messages";
import { expenseMessages } from "./messages";

/** Turns a database error from saving or deleting an expense into a Hebrew message. */
export function expenseDbErrorMessage(error: DbErrorLike): string {
  const msg = error.message ?? "";
  if (/at least one participant/i.test(msg)) return expenseMessages.participantsRequired;
  if (/exceeds the unit headcount/i.test(msg)) return expenseMessages.headcountExceeds;
  if (/not editable/i.test(msg)) return eventMessages.notAllowed;
  if (error.code === "23503" || /foreign key/i.test(msg)) return expenseMessages.unitGone;
  return dbErrorMessage(error);
}
