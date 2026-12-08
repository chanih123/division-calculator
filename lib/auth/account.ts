// Account flags kept in Supabase app_metadata, and the temporary-password helpers.
// Pure code, no I/O. Users cannot change their own app_metadata (only the secret key
// or the SQL Editor can), unlike user_metadata, so these flags can be trusted.

import { messages } from "./messages";
import { validateNewPassword } from "./validation";

type AppMetadata = Record<string, unknown> | null | undefined;

/** The site admin: app_metadata.site_admin = true, set once from the SQL Editor. */
export function isSiteAdmin(appMetadata: AppMetadata): boolean {
  return appMetadata?.site_admin === true;
}

/** Set by the site admin with a temporary password; cleared once the user picks their own. */
export function mustChangePassword(appMetadata: AppMetadata): boolean {
  return appMetadata?.must_change_password === true;
}

export const CHANGE_PASSWORD_PATH = "/account/password";

// No look-alike characters (0/O, 1/l/I), so it is easy to read out or type.
const ALPHABET = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/** A random temporary password, 10 characters. Works in the browser and on the server. */
export function generateTempPassword(length = 10): string {
  const out: string[] = [];
  const buf = new Uint8Array(1);
  while (out.length < length) {
    crypto.getRandomValues(buf);
    // Rejection sampling: every character equally likely.
    if (buf[0] < 256 - (256 % ALPHABET.length)) out.push(ALPHABET[buf[0] % ALPHABET.length]);
  }
  return out.join("");
}

export type PasswordChangeErrors = Partial<Record<"currentPassword" | "newPassword" | "confirmPassword", string>>;

export function validatePasswordChange(input: {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}): PasswordChangeErrors {
  const errors: PasswordChangeErrors = {};
  if (!input.currentPassword) errors.currentPassword = messages.passwordRequired;
  const newError = validateNewPassword(input.newPassword);
  if (newError) errors.newPassword = newError;
  else if (input.newPassword === input.currentPassword) errors.newPassword = messages.passwordSameAsCurrent;
  else if (input.newPassword !== input.confirmPassword) errors.confirmPassword = messages.passwordMismatch;
  return errors;
}
