import { normalizeIsraeliPhone } from "@/lib/auth/phone";
import {
  MAX_EVENT_NAME_LENGTH,
  MAX_HEADCOUNT,
  MAX_UNIT_NAME_LENGTH,
  MIN_HEADCOUNT,
  eventMessages,
} from "./messages";
import type { SplitMethod } from "@/lib/calc";

export type EventFieldErrors = Partial<
  Record<"eventName" | "unitName" | "headcount" | "splitMethod" | "phone", string>
>;

export function validateEventName(name: string): string | undefined {
  const t = name.trim();
  if (!t) return eventMessages.eventNameRequired;
  if (t.length > MAX_EVENT_NAME_LENGTH) return eventMessages.eventNameTooLong;
}

export function validateUnitName(name: string): string | undefined {
  const t = name.trim();
  if (!t) return eventMessages.unitNameRequired;
  if (t.length > MAX_UNIT_NAME_LENGTH) return eventMessages.unitNameTooLong;
}

/** Parses a headcount typed in a form. Returns null unless it is a whole number in range. */
export function parseHeadcount(input: string): number | null {
  const t = input.trim();
  if (!/^\d{1,3}$/.test(t)) return null;
  const n = Number(t);
  return n >= MIN_HEADCOUNT && n <= MAX_HEADCOUNT ? n : null;
}

export function isSplitMethod(value: string): value is SplitMethod {
  return value === "byHeadcount" || value === "equalPerUnit";
}

/** Empty is allowed (clears the phone). Returns the local number, "" for empty, or null if invalid. */
export function parseOptionalPhone(input: string): string | null {
  if (!input.trim()) return "";
  const r = normalizeIsraeliPhone(input);
  return r.ok ? r.local : null;
}

export function validateNewEvent(input: {
  eventName: string;
  splitMethod: string;
  unitName: string;
  headcount: string;
}): EventFieldErrors {
  const errors: EventFieldErrors = {};
  const eventName = validateEventName(input.eventName);
  const unitName = validateUnitName(input.unitName);
  if (eventName) errors.eventName = eventName;
  if (unitName) errors.unitName = unitName;
  if (!isSplitMethod(input.splitMethod)) errors.splitMethod = eventMessages.splitMethodInvalid;
  if (parseHeadcount(input.headcount) === null) errors.headcount = eventMessages.headcountInvalid;
  return errors;
}

export function validateUnitForm(input: { unitName: string; headcount: string }): EventFieldErrors {
  const errors: EventFieldErrors = {};
  const unitName = validateUnitName(input.unitName);
  if (unitName) errors.unitName = unitName;
  if (parseHeadcount(input.headcount) === null) errors.headcount = eventMessages.headcountInvalid;
  return errors;
}
