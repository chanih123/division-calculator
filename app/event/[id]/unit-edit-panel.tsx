"use client";

import { useActionState, useState } from "react";
import type { ActionState } from "@/components/ui/action-form";
import { Field } from "@/components/ui/field";
import { ClosePanelContext } from "@/components/ui/panel-context";
import { SubmitButton } from "@/components/ui/submit-button";
import { updateUnitDetails } from "../actions";

/**
 * "עריכה" of one user in the event: all fields are saved together with one button,
 * and the panel closes after a successful save, so the card shows the new details.
 * `children` are the separate actions (leave, remove, delete), shown below the form.
 */
export function UnitEditPanel({
  eventId,
  unitId,
  name,
  headcount,
  paymentPhone,
  canEditName,
  canEditHeadcount,
  canEditPhone,
  children,
}: {
  eventId: string;
  unitId: string;
  name: string;
  headcount: number;
  paymentPhone: string | null;
  canEditName: boolean;
  canEditHeadcount: boolean;
  canEditPhone: boolean;
  children?: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [state, formAction] = useActionState<ActionState, FormData>(async (prev, formData) => {
    const result = await updateUnitDetails(prev, formData);
    if (result.saved) setOpen(false);
    return result;
  }, {});
  const hasFields = canEditName || canEditHeadcount || canEditPhone;

  return (
    <div className="border-t border-divider">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex min-h-11 w-full items-center px-5 text-sm font-medium text-link"
      >
        {open ? "סגירה" : "עריכה"}
      </button>

      {open && (
        <div className="flex flex-col gap-5 px-5 pb-5 pt-2">
          {hasFields && (
            <form action={formAction} className="flex flex-col gap-3" noValidate>
              <input type="hidden" name="eventId" value={eventId} />
              <input type="hidden" name="unitId" value={unitId} />
              {state.error && (
                <p role="alert" className="rounded-xl bg-danger-bg px-3.5 py-3 text-sm text-danger">
                  {state.error}
                </p>
              )}
              {canEditName && <Field label="שם" name="unitName" id={`name-${unitId}`} defaultValue={name} />}
              {canEditHeadcount && (
                <Field
                  label="מספר נפשות"
                  name="headcount"
                  id={`headcount-${unitId}`}
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={100}
                  defaultValue={headcount}
                />
              )}
              {canEditPhone && (
                <Field
                  label="טלפון לקבלת תשלום"
                  name="phone"
                  id={`phone-${unitId}`}
                  type="tel"
                  inputMode="tel"
                  dir="ltr"
                  className="text-right"
                  defaultValue={paymentPhone ?? ""}
                />
              )}
              <SubmitButton pendingText="שומר...">אישור</SubmitButton>
            </form>
          )}
          <ClosePanelContext.Provider value={() => setOpen(false)}>{children}</ClosePanelContext.Provider>
        </div>
      )}
    </div>
  );
}
