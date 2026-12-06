"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Field } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { MAX_NAME_LENGTH, MIN_PASSWORD_LENGTH, messages } from "@/lib/auth/messages";
import { signUp, type AuthFormState } from "../actions";

export function SignupForm({ next }: { next: string }) {
  const [state, action] = useActionState<AuthFormState, FormData>(signUp, {});
  const loginHref = next === "/" ? "/login" : `/login?next=${encodeURIComponent(next)}`;

  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      <h1 className="text-2xl font-bold text-ink">הרשמה</h1>
      <input type="hidden" name="next" value={next} />

      {state.message && (
        <p role="alert" className="rounded-xl bg-danger-bg px-3.5 py-3 text-sm text-danger">
          {state.message}
        </p>
      )}

      <Field
        label="שם"
        name="name"
        autoComplete="name"
        maxLength={MAX_NAME_LENGTH + 20}
        defaultValue={state.values?.name}
        error={state.errors?.name}
      />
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
      {state.errors?.phone && state.errors.phone === messages.phoneTaken && (
        <Link href={loginHref} className="-mt-2 text-sm font-medium text-link underline">
          מעבר לכניסה
        </Link>
      )}
      <Field
        label={`סיסמה (לפחות ${MIN_PASSWORD_LENGTH} תווים)`}
        name="password"
        type="password"
        autoComplete="new-password"
        dir="ltr"
        error={state.errors?.password}
        className="text-right"
      />
      <Field
        label="אימות סיסמה"
        name="confirmPassword"
        type="password"
        autoComplete="new-password"
        dir="ltr"
        error={state.errors?.confirmPassword}
        className="text-right"
      />

      <SubmitButton pendingText="נרשמת...">הרשמה</SubmitButton>

      <p className="text-center text-sm text-ink-soft">
        כבר יש לך חשבון?{" "}
        <Link href={loginHref} className="font-medium text-link underline">
          כניסה
        </Link>
      </p>
    </form>
  );
}
