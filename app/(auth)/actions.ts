"use server";

import { redirect } from "next/navigation";
import { messages } from "@/lib/auth/messages";
import { phoneInputToEmail } from "@/lib/auth/phone";
import { safeNextPath } from "@/lib/auth/redirect";
import { validateLogin, validateSignUp, type FieldErrors } from "@/lib/auth/validation";
import { createClient } from "@/lib/supabase/server";

export type AuthFormState = {
  errors?: FieldErrors;
  message?: string;
  // Returned so the form can refill what the user typed (never the passwords).
  values?: { name?: string; phone?: string };
};

function text(formData: FormData, key: string): string {
  const v = formData.get(key);
  return typeof v === "string" ? v : "";
}

type AuthErrorLike = { code?: string; status?: number; message?: string };

function isRateLimit(e: AuthErrorLike) {
  return e.status === 429 || e.code === "over_request_rate_limit";
}

export async function signUp(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const name = text(formData, "name");
  const phone = text(formData, "phone");
  const password = text(formData, "password");
  const confirmPassword = text(formData, "confirmPassword");
  const values = { name, phone };

  const errors = validateSignUp({ name, phone, password, confirmPassword });
  if (Object.keys(errors).length > 0) return { errors, values };

  const parsed = phoneInputToEmail(phone);
  if (!parsed.ok) return { errors: { phone: messages.phoneInvalid }, values };

  const supabase = await createClient();
  const { error } = await supabase.auth.signUp({
    email: parsed.email,
    password,
    // The database trigger creates the profile from this metadata.
    options: { data: { display_name: name.trim(), phone: parsed.local } },
  });

  if (error) {
    const e = error as AuthErrorLike;
    // Visible in the `npm run dev` terminal only; never shown to the user.
    console.error("signUp failed: " + JSON.stringify({ code: e.code, status: e.status, message: e.message }));
    if (isRateLimit(e)) return { message: messages.tooManyAttempts, values };
    // An existing e-mail, or the profile trigger rejecting a duplicate phone.
    if (e.code === "user_already_exists" || /already|database error/i.test(e.message ?? "")) {
      return { errors: { phone: messages.phoneTaken }, values };
    }
    return { message: messages.generic, values };
  }

  redirect(safeNextPath(text(formData, "next")));
}

export async function logIn(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const phone = text(formData, "phone");
  const password = text(formData, "password");
  const values = { phone };

  const errors = validateLogin({ phone, password });
  if (Object.keys(errors).length > 0) return { errors, values };

  const parsed = phoneInputToEmail(phone);
  if (!parsed.ok) return { errors: { phone: messages.phoneInvalid }, values };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email: parsed.email, password });

  if (error) {
    const e = error as AuthErrorLike;
    console.error("logIn failed: " + JSON.stringify({ code: e.code, status: e.status, message: e.message }));
    if (isRateLimit(e)) return { message: messages.tooManyAttempts, values };
    // One message for a wrong password and an unknown phone, so we do not reveal who is registered.
    if (e.code === "invalid_credentials" || e.status === 400) return { message: messages.badCredentials, values };
    return { message: messages.generic, values };
  }

  redirect(safeNextPath(text(formData, "next")));
}

export async function logOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
