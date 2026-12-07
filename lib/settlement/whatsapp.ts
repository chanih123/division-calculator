// WhatsApp reminders for a pending transfer. Pure code, no I/O.
import { normalizeIsraeliPhone } from "@/lib/auth/phone";
import { formatPhone } from "@/lib/events/units";

/** "050-1234567" -> "972501234567" (the format wa.me needs). Null if it is not a valid Israeli number. */
export function toInternationalPhone(input: string | null | undefined): string | null {
  if (!input) return null;
  const r = normalizeIsraeliPhone(input);
  return r.ok ? `972${r.local.slice(1)}` : null;
}

const grouping = new Intl.NumberFormat("en-US");

/**
 * "היי, לפי ההתחשבנות של 'סופ"ש בצפון': אתה צריך להעביר 80 ₪ למשפחת מזרחי (050-1234567)."
 * Sent to the person who pays, so it speaks to them directly. Without a phone for the
 * receiver, the part in parentheses is left out.
 */
export function reminderMessage(input: {
  eventName: string;
  toName: string;
  shekels: number;
  toPhone: string | null;
}): string {
  const phone = input.toPhone ? ` (${formatPhone(input.toPhone)})` : "";
  return `היי, לפי ההתחשבנות של '${input.eventName}': אתה צריך להעביר ${grouping.format(input.shekels)} ₪ ל${input.toName}${phone}.`;
}

/** A link that opens WhatsApp to this number with the message ready. */
export function whatsappLink(internationalPhone: string, text: string): string {
  return `https://wa.me/${internationalPhone}?text=${encodeURIComponent(text)}`;
}

export interface ReminderRecipient {
  /** The user's name, or null for the phone the organizer entered for a unit without users. */
  name: string | null;
  /** International format, e.g. "972501234567". */
  phone: string;
}

/**
 * Who gets the reminder: every user connected to the paying unit. A unit without
 * users gets it at the phone the organizer entered. Users without a valid phone
 * are skipped; an empty list means there is nobody to send to.
 */
export function reminderRecipients(unit: {
  members: { name: string; phone: string | null }[];
  paymentPhone: string | null;
}): ReminderRecipient[] {
  if (unit.members.length === 0) {
    const phone = toInternationalPhone(unit.paymentPhone);
    return phone ? [{ name: null, phone }] : [];
  }
  return unit.members.flatMap((m) => {
    const phone = toInternationalPhone(m.phone);
    return phone ? [{ name: m.name, phone }] : [];
  });
}
