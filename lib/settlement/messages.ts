// User-facing settlement messages, in Hebrew. On screen a payment unit is "משתמש".
import { dbErrorMessage, type DbErrorLike } from "@/lib/events/errors";

export const settlementMessages = {
  stale: "הדוח התעדכן בינתיים. כדאי לרענן את הדף ולנסות שוב",
  notClosed: "האירוע לא סגור כרגע, אי אפשר לסמן תשלומים",
  earlierRound: "הסימון הזה שייך לסגירה קודמת ואי אפשר לבטל אותו",
  notAllowed: "רק מי שבמשתמש המשלם, או מארגן, יכול לסמן את ההעברה הזו",
  closeConfirm:
    "אחרי הסגירה אי אפשר להוסיף, לערוך או למחוק הוצאות ומשתמשים. אפשר לפתוח מחדש בכל עת. לסגור את האירוע?",
  reopenConfirm:
    "האירוע ייפתח שוב להוספה ועריכה של הוצאות. תשלומים שכבר סומנו נשמרים ונלקחים בחשבון. לפתוח מחדש?",
  unmarkConfirm: "לבטל את הסימון? ההעברה תחזור להיות ממתינה.",
  roundingNote: "הסכומים מעוגלים לשקל",
  noPhoneForReminder: "אין טלפון לתזכורת",
  noPaymentPhone: "לא הוזן טלפון לתשלום",
} as const;

/** A database error from the settlement functions, in Hebrew. */
export function settlementErrorMessage(error: DbErrorLike): string {
  const msg = error.message ?? "";
  if (error.code === "40001" || /settlement changed/i.test(msg)) return settlementMessages.stale;
  if (/earlier round/i.test(msg)) return settlementMessages.earlierRound;
  if (/only while the event is closed|only a closed event/i.test(msg)) return settlementMessages.notClosed;
  if (/paying unit or an organizer/i.test(msg)) return settlementMessages.notAllowed;
  return dbErrorMessage(error);
}
