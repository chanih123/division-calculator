import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { mustChangePassword } from "@/lib/auth/account";
import { createClient } from "@/lib/supabase/server";
import { PasswordForm } from "./password-form";

export const metadata: Metadata = { title: "שינוי סיסמה | מחשבון חלוקה" };

export default function PasswordPage() {
  return (
    <Suspense fallback={<main className="flex-1" aria-busy="true" />}>
      <PasswordScreen />
    </Suspense>
  );
}

async function PasswordScreen() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/login");

  return (
    <main className="mx-auto flex w-full max-w-[420px] flex-1 flex-col gap-4 px-5 py-8">
      <PasswordForm forced={mustChangePassword(data.user.app_metadata)} />
    </main>
  );
}
