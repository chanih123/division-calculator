"use client";

import { useActionState, useState } from "react";
import { Field } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import type { ActionState } from "@/components/ui/action-form";
import { addUnitViaInvite, joinUnit } from "@/app/event/actions";

/** "זה אני": joins an existing user entry. */
export function ThisIsMeButton({ token, unitId }: { token: string; unitId: string }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(joinUnit, {});
  return (
    <form action={action} className="flex flex-col items-end gap-1">
      <input type="hidden" name="token" value={token} />
      <input type="hidden" name="unitId" value={unitId} />
      <button
        type="submit"
        disabled={pending}
        className="min-h-11 rounded-2xl bg-primary px-5 text-sm font-bold text-on-primary disabled:opacity-60"
      >
        {pending ? "מצרף..." : "זה אני"}
      </button>
      {state.error && (
        <p role="alert" className="text-sm text-danger">
          {state.error}
        </p>
      )}
    </form>
  );
}

/** "הוספה": a new user entry, and I join it. */
export function AddUnitForm({ token }: { token: string }) {
  const [open, setOpen] = useState(false);
  const [state, action] = useActionState<ActionState, FormData>(addUnitViaInvite, {});
  const errors = state.fieldErrors ?? {};
  const values = state.values ?? {};

  if (!open && !state.error && !state.fieldErrors) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="h-[54px] rounded-2xl bg-tint text-base font-bold text-link"
      >
        הוספה
      </button>
    );
  }

  return (
    <form action={action} className="flex flex-col gap-4 rounded-[20px] bg-white p-5" noValidate>
      <input type="hidden" name="token" value={token} />
      <h2 className="text-lg font-bold text-ink">הוספה</h2>
      <p className="text-sm text-ink-soft">אין אותי ברשימה. נא למלא שם ומספר נפשות.</p>
      {state.error && (
        <p role="alert" className="rounded-xl bg-danger-bg px-3.5 py-3 text-sm text-danger">
          {state.error}
        </p>
      )}
      <Field
        label="שם (למשל משפחת כהן)"
        name="unitName"
        defaultValue={values.unitName}
        error={errors.unitName}
      />
      <Field
        label="מספר נפשות"
        name="headcount"
        type="number"
        inputMode="numeric"
        min={1}
        max={100}
        defaultValue={values.headcount ?? "1"}
        error={errors.headcount}
      />
      <SubmitButton pendingText="מוסיף...">הוספה</SubmitButton>
    </form>
  );
}
