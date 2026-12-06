import type { Metadata } from "next";
import { Suspense } from "react";
import { safeNextPath } from "@/lib/auth/redirect";
import { SignupForm } from "./signup-form";

export const metadata: Metadata = { title: "הרשמה | מחשבון חלוקה" };

export default function SignupPage({ searchParams }: PageProps<"/signup">) {
  return (
    <Suspense fallback={null}>
      <Form searchParams={searchParams} />
    </Suspense>
  );
}

async function Form({ searchParams }: { searchParams: PageProps<"/signup">["searchParams"] }) {
  const { next } = await searchParams;
  return <SignupForm next={safeNextPath(typeof next === "string" ? next : undefined)} />;
}
