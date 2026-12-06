"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Field } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { messages } from "@/lib/auth/messages";
import { logIn, type AuthFormState } from "../actions";

export function LoginForm({ next }: { next: string }) {
  const [state, action] = useActionState<AuthFormState, FormData>(logIn, {});
  const signupHref = next === "/" ? "/signup" : `/signup?next=${encodeURIComponent(next)}`;

  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      <h1 className="text-2xl font-bold text-ink">כניסה</h1>
      <input type="hidden" name="next" value={next} />

      {state.message && (
        <p role="alert" className="rounded-xl bg-danger-bg px-3.5 py-3 text-sm text-danger">
          {state.message}
        </p>
      )}

      <Field
        label="מספר טלפון"
        name="phone"
        type="tel"
        inputMode="tel"
        autoComplete="tel"
        dir="ltr"
        defaultValue={state.values?.phone}
        error={state.errors?.phone}
        className="text-right"
      />
      <Field
        label="סיסמה"
        name="password"
        type="password"
        autoComplete="current-password"
        dir="ltr"
        error={state.errors?.password}
        className="text-right"
      />

      <SubmitButton pendingText="נכנסת...">כניסה</SubmitButton>

      <p className="text-center text-sm text-ink-soft">{messages.forgotPassword}</p>
      <p className="text-center text-sm text-ink-soft">
        אין לך חשבון?{" "}
        <Link href={signupHref} className="font-medium text-link underline">
          הרשמה
        </Link>
      </p>
    </form>
  );
}
