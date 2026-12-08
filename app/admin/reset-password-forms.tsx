"use client";

import { useActionState, useState } from "react";
import { Field } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import { generateTempPassword } from "@/lib/auth/account";
import { messages } from "@/lib/auth/messages";
import { findUser, setTempPassword, type AdminFormState, type FoundUser } from "./actions";

/** Step 1: find the user by phone. Step 2: set a temporary password for them. */
export function ResetPasswordForms() {
  const [lookup, lookupAction] = useActionState<AdminFormState, FormData>(findUser, {});

  return (
    <section aria-labelledby="reset-title" className="flex flex-col gap-4 rounded-[20px] bg-white p-5">
      <div className="flex flex-col gap-1">
        <h2 id="reset-title" className="text-lg font-bold text-ink">
          איפוס סיסמה
        </h2>
        <p className="text-sm text-ink-soft">
          קובעים סיסמה זמנית ושולחים אותה למשתמש. בכניסה הבאה הוא יתבקש לבחור סיסמה משלו.
        </p>
      </div>

      <form action={lookupAction} className="flex flex-col gap-3" noValidate>
        <Field
          label="מספר הטלפון של המשתמש"
          name="phone"
          type="tel"
          inputMode="tel"
          dir="ltr"
          error={lookup.fieldError}
          className="text-right"
        />
        <SubmitButton pendingText="מחפש..." size="small">
          חיפוש
        </SubmitButton>
      </form>

      {/* key: a new search starts step 2 from scratch. */}
      {lookup.found && <SetPasswordForm key={lookup.found.id} user={lookup.found} />}
    </section>
  );
}

function SetPasswordForm({ user }: { user: FoundUser }) {
  const [state, action] = useActionState<AdminFormState, FormData>(setTempPassword, {});
  const [password, setPassword] = useState("");

  return (
    <form action={action} className="flex flex-col gap-3 border-t border-divider pt-4" noValidate>
      <input type="hidden" name="phone" value={user.phone} />
      <p className="text-base text-ink">
        נמצא: <span className="font-bold">{user.name}</span>{" "}
        <span className="text-ink-soft" dir="ltr">
          {user.phone}
        </span>
      </p>

      {state.error && (
        <p role="alert" className="rounded-xl bg-danger-bg px-3.5 py-3 text-sm text-danger">
          {state.error}
        </p>
      )}

      <Field
        label="סיסמה זמנית"
        name="password"
        type="text"
        autoComplete="off"
        dir="ltr"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        error={state.fieldError}
        className="text-right"
      />
      <button
        type="button"
        onClick={() => setPassword(generateTempPassword())}
        className="min-h-11 rounded-2xl bg-tint px-4 text-sm font-medium text-link"
      >
        יצירת סיסמה
      </button>
      <SubmitButton pendingText="שומר..." size="small">
        קביעת סיסמה זמנית
      </SubmitButton>

      {state.done && (
        <p role="status" className="rounded-xl bg-done-bg px-3.5 py-3 text-sm text-done-text">
          {messages.tempPasswordSet}
        </p>
      )}
    </form>
  );
}
