"use client";

import { useActionState } from "react";
import { Field } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import type { ActionState } from "@/components/ui/action-form";
import { splitMethodLabels } from "@/lib/events/messages";
import { createEvent } from "../actions";

const methodHints = {
  byHeadcount: "כל אחד משלם לפי מספר הנפשות שלו. מתאים למשפחות",
  equalPerUnit: "כל משתמש משלם אותו סכום, בלי קשר למספר הנפשות",
} as const;

export function NewEventForm() {
  const [state, action] = useActionState<ActionState, FormData>(createEvent, {});
  const errors = state.fieldErrors ?? {};
  const values = state.values ?? {};
  const method = values.splitMethod === "equalPerUnit" ? "equalPerUnit" : "byHeadcount";

  return (
    <form action={action} className="flex flex-col gap-4 rounded-[20px] bg-white p-5" noValidate>
      {state.error && (
        <p role="alert" className="rounded-xl bg-danger-bg px-3.5 py-3 text-sm text-danger">
          {state.error}
        </p>
      )}

      <Field label="שם האירוע" name="eventName" defaultValue={values.eventName} error={errors.eventName} />

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1.5 text-sm font-medium text-ink">שיטת חלוקה</legend>
        {(["byHeadcount", "equalPerUnit"] as const).map((m) => (
          <label
            key={m}
            className="flex min-h-11 cursor-pointer items-start gap-3 rounded-xl border border-line px-3.5 py-3 has-[:checked]:border-link has-[:checked]:bg-tint"
          >
            <input type="radio" name="splitMethod" value={m} defaultChecked={method === m} className="mt-1" />
            <span className="flex flex-col">
              <span className="text-base font-medium text-ink">{splitMethodLabels[m]}</span>
              <span className="text-sm text-ink-soft">{methodHints[m]}</span>
            </span>
          </label>
        ))}
        {errors.splitMethod && <p className="text-sm text-danger">{errors.splitMethod}</p>}
      </fieldset>

      <div className="flex flex-col gap-4 border-t border-divider pt-4">
        <p className="text-sm text-ink-soft">את המארגנת של האירוע. נא למלא את הפרטים שלך באירוע:</p>
        <Field
          label="השם שלי באירוע (למשל משפחת כהן)"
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
      </div>

      <SubmitButton pendingText="יוצר...">יצירת אירוע</SubmitButton>
    </form>
  );
}
