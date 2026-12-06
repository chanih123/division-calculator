// Israeli phone numbers: normalization and the internal e-mail used for Supabase Auth.
// Pure code, no I/O.

export type PhoneResult = { ok: true; local: string } | { ok: false };

// Internal e-mail domain. ".invalid" is reserved by RFC 2606, so it can never belong to anyone.
export const INTERNAL_EMAIL_DOMAIN = "phone.invalid";

// Mobile: 05X + 7 digits (10 digits). Landline / VoIP: 0[2-4,8,9] + 7 digits (9 digits).
const MOBILE = /^05\d{8}$/;
const LANDLINE = /^0[23489]\d{7}$/;

/**
 * Normalizes an Israeli number to local format ("0501234567").
 * Accepts spaces, dashes, dots, parentheses, invisible direction marks,
 * and the +972 / 972 / 00972 prefixes.
 */
export function normalizeIsraeliPhone(input: string): PhoneResult {
  // Keep digits and a possible leading "+"; drop everything else (spaces, dashes, LRM/RLM...).
  let s = input.replace(/[^\d+]/g, "");
  if (s.startsWith("+")) s = s.slice(1);
  if (s.includes("+")) return { ok: false };
  if (s.startsWith("00972")) s = s.slice(2);
  if (s.startsWith("972")) s = "0" + s.slice(3);

  return MOBILE.test(s) || LANDLINE.test(s) ? { ok: true, local: s } : { ok: false };
}

/** "0501234567" -> "972501234567@phone.invalid". Expects an already-normalized number. */
export function phoneToInternalEmail(local: string): string {
  if (!MOBILE.test(local) && !LANDLINE.test(local)) {
    throw new Error("phoneToInternalEmail expects a normalized Israeli number");
  }
  return `972${local.slice(1)}@${INTERNAL_EMAIL_DOMAIN}`;
}

/** Normalizes and converts in one step. */
export function phoneInputToEmail(input: string): { ok: true; local: string; email: string } | { ok: false } {
  const r = normalizeIsraeliPhone(input);
  return r.ok ? { ok: true, local: r.local, email: phoneToInternalEmail(r.local) } : { ok: false };
}
