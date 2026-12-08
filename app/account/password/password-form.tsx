"use client";

import { useActionState } from "react";
import { Field } from "@/components/ui/field";
import { BackLink } from "@/components/ui/page-header";
import { SubmitButton } from "@/components/ui/submit-button";
import { messages } from "@/lib/auth/messages";
import { logOut } from "../../(auth)/actions";
import { changePassword, type PasswordFormState } from "../actions";

/** forced: signed in with a temporary password, so there is no way back until it is changed. */
export function PasswordForm({ forced }: { forced: boolean }) {
  const [state, action] = useActionState<PasswordFormState, FormData>(changePassword, {});

  return (
    <div className="flex flex-col gap-4">
      <header className="flex items-center gap-3">
        {!forced && <BackLink href="/" />}
        <h1 className="text-2xl font-bold text-ink">שינוי סיסמה</h1>
      </header>

      {forced && <p className="rounded-[20px] bg-white p-5 text-sm text-ink">{messages.mustChangePassword}</p>}

      <form action={action} className="flex flex-col gap-4 rounded-[20px] bg-white p-5" noValidate>
        {state.message && (
          <p role="alert" className="rounded-xl bg-danger-bg px-3.5 py-3 text-sm text-danger">
            {state.message}
          </p>
        )}
        <Field
          label={forced ? "הסיסמה הזמנית" : "הסיסמה הנוכחית"}
          name="currentPassword"
          type="password"
          autoComplete="current-password"
          dir="ltr"
          error={state.errors?.currentPassword}
          className="text-right"
        />
        <Field
          label="סיסמה חדשה"
          name="newPassword"
          type="password"
          autoComplete="new-password"
          dir="ltr"
          error={state.errors?.newPassword}
          className="text-right"
        />
        <Field
          label="אימות הסיסמה החדשה"
          name="confirmPassword"
          type="password"
          autoComplete="new-password"
          dir="ltr"
          error={state.errors?.confirmPassword}
          className="text-right"
        />
        <SubmitButton pendingText="שומר...">שמירת הסיסמה</SubmitButton>
      </form>

      {forced && (
        <form action={logOut}>
          <button type="submit" className="min-h-11 w-full rounded-2xl bg-tint text-sm font-medium text-link">
            יציאה
          </button>
        </form>
      )}
    </div>
  );
}
