import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BackLink } from "@/components/ui/page-header";
import { getSiteAdmin } from "@/lib/admin/server";
import { ResetPasswordForms } from "./reset-password-forms";

export const metadata: Metadata = { title: "ניהול | מחשבון חלוקה" };

export default function AdminPage() {
  return (
    <Suspense fallback={<main className="flex-1" aria-busy="true" />}>
      <AdminScreen />
    </Suspense>
  );
}

// Site admin only. Anyone else gets "not found", as if the page did not exist.
async function AdminScreen() {
  if (!(await getSiteAdmin())) notFound();

  return (
    <main className="mx-auto flex w-full max-w-[640px] flex-1 flex-col gap-4 px-5 py-8">
      <header className="flex items-center gap-3">
        <BackLink href="/" />
        <h1 className="text-2xl font-bold text-ink">ניהול</h1>
      </header>
      <ResetPasswordForms />
    </main>
  );
}
