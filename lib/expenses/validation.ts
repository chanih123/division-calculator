// Checks of the expense form, run in the browser before sending and again on the server.
// The calculation engine's own checks stay only as a safety net.
import type { Agorot } from "@/lib/calc";
import {
  MAX_AMOUNT_AGOROT,
  MAX_DESCRIPTION_LENGTH,
  MAX_RECEIPT_FILE_BYTES,
  expenseMessages,
} from "./messages";

export type ParseResult = { ok: true; agorot: Agorot } | { ok: false; error: string };

/**
 * Shekels typed by a person -> agorot. Accepts "160", "160.5", "160,50", "1,200", "1,200.50",
 * with spaces or "₪" around. Never goes through floating point.
 */
export function parseShekels(input: string): ParseResult {
  let t = input.replace(/[\s₪‎‏]/g, "");
  if (!t) return { ok: false, error: expenseMessages.amountRequired };
  if (/^-/.test(t)) return { ok: false, error: expenseMessages.amountNotPositive };

  if (/^\d{1,3}(,\d{3})+(\.\d*)?$/.test(t)) {
    t = t.replace(/,/g, ""); // thousands separators
  } else {
    t = t.replace(",", "."); // decimal comma
  }
  const m = /^(\d*)(?:\.(\d*))?$/.exec(t);
  if (!m || (m[1] === "" && !m[2])) return { ok: false, error: expenseMessages.amountInvalid };

  const whole = m[1] || "0";
  const fraction = m[2] ?? "";
  if (fraction.length > 2) return { ok: false, error: expenseMessages.amountTooManyDecimals };
  if (whole.replace(/^0+/, "").length > 7) return { ok: false, error: expenseMessages.amountTooLarge };

  const agorot = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  if (agorot <= 0) return { ok: false, error: expenseMessages.amountNotPositive };
  if (agorot > MAX_AMOUNT_AGOROT) return { ok: false, error: expenseMessages.amountTooLarge };
  return { ok: true, agorot };
}

/** Agorot -> the text to put back in the amount field: "160", "45.9" -> "45.90". */
export function agorotToInput(agorot: Agorot): string {
  const whole = Math.floor(agorot / 100);
  const rest = agorot % 100;
  return rest === 0 ? String(whole) : `${whole}.${String(rest).padStart(2, "0")}`;
}

/** A real calendar day written as YYYY-MM-DD. */
export function isValidDay(day: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (y < 2000 || y > 2100) return false;
  const date = new Date(Date.UTC(y, mo - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === mo - 1 && date.getUTCDate() === d;
}

/** Today in Israel, as YYYY-MM-DD (the default day of a new expense). */
export function todayInIsrael(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jerusalem" }).format(now);
}

export interface ExpenseFormInput {
  amount: string;
  description: string;
  paidBy: string;
  date: string;
  /** Only the units that take part, each with the headcount chosen for this expense. */
  participants: { unitId: string; headcount: number }[];
}

export interface ValidExpense {
  amount: Agorot;
  description: string;
  paidBy: string;
  date: string;
  /** headcountOverride null = the unit's full headcount (follows later headcount changes). */
  participants: { unitId: string; headcountOverride: number | null }[];
}

export type ExpenseFieldErrors = Partial<
  Record<"amount" | "description" | "paidBy" | "date" | "participants" | "receipt", string>
>;

export type ExpenseValidation =
  | { ok: true; value: ValidExpense }
  | { ok: false; errors: ExpenseFieldErrors };

export function validateExpenseForm(
  input: ExpenseFormInput,
  units: { id: string; name: string; headcount: number }[],
): ExpenseValidation {
  const errors: ExpenseFieldErrors = {};
  const unitById = new Map(units.map((u) => [u.id, u]));

  const amount = parseShekels(input.amount);
  if (!amount.ok) errors.amount = amount.error;

  const description = input.description.trim();
  if (description.length > MAX_DESCRIPTION_LENGTH) errors.description = expenseMessages.descriptionTooLong;

  if (!unitById.has(input.paidBy)) errors.paidBy = expenseMessages.paidByRequired;
  if (!isValidDay(input.date)) errors.date = expenseMessages.dateInvalid;

  const seen = new Set<string>();
  const participants: ValidExpense["participants"] = [];
  for (const p of input.participants) {
    const unit = unitById.get(p.unitId);
    if (!unit || seen.has(p.unitId)) continue; // unknown or repeated: ignored
    seen.add(p.unitId);
    if (!Number.isInteger(p.headcount) || p.headcount < 1 || p.headcount > unit.headcount) {
      errors.participants ??= expenseMessages.headcountRange(unit.name, unit.headcount);
      continue;
    }
    participants.push({
      unitId: unit.id,
      headcountOverride: p.headcount === unit.headcount ? null : p.headcount,
    });
  }
  if (participants.length === 0 && !errors.participants) {
    errors.participants = expenseMessages.participantsRequired;
  }

  if (Object.keys(errors).length > 0 || !amount.ok) return { ok: false, errors };
  return { ok: true, value: { amount: amount.agorot, description, paidBy: input.paidBy, date: input.date, participants } };
}

/** The photo chosen for a receipt, before compression. */
export function validateReceiptFile(file: { type: string; size: number }): string | undefined {
  if (!file.type.startsWith("image/")) return expenseMessages.receiptNotImage;
  if (file.size > MAX_RECEIPT_FILE_BYTES) return expenseMessages.receiptTooLarge;
}

const RECEIPT_FILE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$/;

/** A receipt path the app itself creates: "<event_id>/<random uuid>.jpg". */
export function isReceiptPathFor(eventId: string, path: string): boolean {
  const [folder, file, ...rest] = path.split("/");
  return folder === eventId && rest.length === 0 && RECEIPT_FILE.test(file ?? "");
}

/**
 * A receipt path that may be deleted for an expense of this event: directly inside the
 * event's folder ("<event_id>/<file>"), with no sub-folders and no "..".
 */
export function isInEventFolder(eventId: string, path: string): boolean {
  const [folder, file, ...rest] = path.split("/");
  return UUID_ONLY.test(eventId) && folder === eventId && rest.length === 0 && !!file && file !== "." && file !== "..";
}

const UUID_ONLY = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The size of the compressed photo: the long side at most `maxSide`, never enlarged. */
export function fitWithin(width: number, height: number, maxSide: number): { width: number; height: number } {
  const scale = Math.min(1, maxSide / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}
