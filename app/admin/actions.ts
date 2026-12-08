"use server";

import { notFound } from "next/navigation";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getSiteAdmin } from "@/lib/admin/server";
import { messages } from "@/lib/auth/messages";
import { normalizeIsraeliPhone } from "@/lib/auth/phone";
import { validateNewPassword } from "@/lib/auth/validation";
import { createSecretClient } from "@/lib/supabase/admin";

export type FoundUser = { id: string; name: string; phone: string };
export type AdminFormState = {
  error?: string;
  fieldError?: string;
  found?: FoundUser;
  done?: boolean;
};

function text(formData: FormData, key: string): string {
  const v = formData.get(key);
  return typeof v === "string" ? v : "";
}

/** Looks the user up through admin_find_user(), which checks site admin in the database too. */
async function findByPhone(supabase: SupabaseClient, input: string): Promise<FoundUser | string> {
  const phone = normalizeIsraeliPhone(input);
  if (!phone.ok) return messages.phoneInvalid;
  const { data, error } = await supabase.rpc("admin_find_user", { p_phone: phone.local });
  if (error) {
    console.error("admin_find_user failed: " + JSON.stringify({ code: error.code, message: error.message }));
    return messages.generic;
  }
  const row = (data as { id: string; display_name: string }[] | null)?.[0];
  return row ? { id: row.id, name: row.display_name, phone: phone.local } : messages.userNotFound;
}

export async function findUser(_prev: AdminFormState, formData: FormData): Promise<AdminFormState> {
  const admin = await getSiteAdmin();
  if (!admin) notFound();

  const result = await findByPhone(admin.supabase, text(formData, "phone"));
  return typeof result === "string" ? { fieldError: result } : { found: result };
}

/**
 * Sets a temporary password for the user with this phone. The user is sent to the
 * change-password screen on their next sign-in (app_metadata.must_change_password).
 */
export async function setTempPassword(_prev: AdminFormState, formData: FormData): Promise<AdminFormState> {
  const admin = await getSiteAdmin();
  if (!admin) notFound();

  // Looked up again by phone: the user id never comes from the browser.
  const found = await findByPhone(admin.supabase, text(formData, "phone"));
  if (typeof found === "string") return { error: found };

  const password = text(formData, "password");
  const passwordError = validateNewPassword(password);
  if (passwordError) return { found, fieldError: passwordError };

  const secret = createSecretClient();
  if (!secret) return { found, error: messages.adminUnavailable };

  const { error } = await secret.auth.admin.updateUserById(found.id, {
    password,
    app_metadata: { must_change_password: true },
  });
  if (error) {
    console.error("admin password reset failed: " + JSON.stringify({ code: error.code, message: error.message }));
    return { found, error: messages.generic };
  }
  return { found, done: true };
}
