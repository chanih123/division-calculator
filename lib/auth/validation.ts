import { MAX_NAME_LENGTH, MIN_PASSWORD_LENGTH, messages } from "./messages";
import { normalizeIsraeliPhone } from "./phone";

export type FieldErrors = Partial<Record<"name" | "phone" | "password" | "confirmPassword", string>>;

export function validateName(name: string): string | undefined {
  const trimmed = name.trim();
  if (!trimmed) return messages.nameRequired;
  if (trimmed.length > MAX_NAME_LENGTH) return messages.nameTooLong;
}

export function validatePhone(phone: string): string | undefined {
  if (!phone.trim()) return messages.phoneRequired;
  if (!normalizeIsraeliPhone(phone).ok) return messages.phoneInvalid;
}

export function validateNewPassword(password: string): string | undefined {
  if (!password) return messages.passwordRequired;
  if (password.length < MIN_PASSWORD_LENGTH) return messages.passwordTooShort;
}

export function validateSignUp(input: {
  name: string;
  phone: string;
  password: string;
  confirmPassword: string;
}): FieldErrors {
  const errors: FieldErrors = {};
  const name = validateName(input.name);
  const phone = validatePhone(input.phone);
  const password = validateNewPassword(input.password);
  if (name) errors.name = name;
  if (phone) errors.phone = phone;
  if (password) errors.password = password;
  else if (input.password !== input.confirmPassword) errors.confirmPassword = messages.passwordMismatch;
  return errors;
}

// Login does not enforce the minimum length: older passwords must still work.
export function validateLogin(input: { phone: string; password: string }): FieldErrors {
  const errors: FieldErrors = {};
  const phone = validatePhone(input.phone);
  if (phone) errors.phone = phone;
  if (!input.password) errors.password = messages.passwordRequired;
  return errors;
}
