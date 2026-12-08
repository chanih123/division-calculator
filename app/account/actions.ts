"use server";

import { redirect } from "next/navigation";
import { mustChangePassword, validatePasswordChange, type PasswordChangeErrors } from "@/lib/auth/account";
import { messages } from "@/lib/auth/messages";
import { createSecretClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export type PasswordFormState = { errors?: PasswordChangeErrors; message?: string };

function text(formData: FormData, key: string): string {
  const v = formData.get(key);
  return typeof v === "string" ? v : "";
}

function logFail(step: string, e: { code?: string; status?: number; message?: string }) {
  console.error(`change password (${step}) failed: ` + JSON.stringify({ code: e.code, status: e.status, message: e.message }));
}

/**
 * The signed-in user picks a new password. Checks the current one first. If the site
 * admin had set a temporary password, the "must change" flag is cleared (secret key:
 * users cannot change their own app_metadata) and the session is refreshed, so the
 * next page no longer sends the user back here.
 */
export async function changePassword(_prev: PasswordFormState, formData: FormData): Promise<PasswordFormState> {
  const input = {
    currentPassword: text(formData, "currentPassword"),
    newPassword: text(formData, "newPassword"),
    confirmPassword: text(formData, "confirmPassword"),
  };
  const errors = validatePasswordChange(input);
  if (Object.keys(errors).length > 0) return { errors };

  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  const user = data.user;
  if (!user?.email) redirect("/login");

  const { error: signInError } = await supabase.auth.signInWithPassword({
    email: user.email,
    password: input.currentPassword,
  });
  if (signInError) {
    logFail("check current", signInError);
    if (signInError.status === 429) return { message: messages.tooManyAttempts };
    return { errors: { currentPassword: messages.currentPasswordWrong } };
  }

  const { error: updateError } = await supabase.auth.updateUser({ password: input.newPassword });
  if (updateError) {
    logFail("update", updateError);
    return { message: messages.generic };
  }

  if (mustChangePassword(user.app_metadata)) {
    const secret = createSecretClient();
    if (!secret) {
      console.error("change password: SUPABASE_SECRET_KEY is not configured, the flag stays on");
      return { message: messages.adminUnavailable };
    }
    const { error: flagError } = await secret.auth.admin.updateUserById(user.id, {
      app_metadata: { must_change_password: false },
    });
    if (flagError) {
      logFail("clear flag", flagError);
      return { message: messages.generic };
    }
    // New token, without the flag, in the session cookie.
    await supabase.auth.refreshSession();
  }

  redirect("/");
}
