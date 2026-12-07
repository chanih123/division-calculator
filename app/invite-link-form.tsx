"use client";

import { useActionState } from "react";
import { Field } from "@/components/ui/field";
import { SubmitButton } from "@/components/ui/submit-button";
import type { ActionState } from "@/components/ui/action-form";
import { openInvite } from "./event/actions";

/** Home screen: paste an invite link instead of opening it from outside the site. */
export function InviteLinkForm() {
  const [state, action] = useActionState<ActionState, FormData>(openInvite, {});
  return (
    <details className="rounded-2xl bg-white">
      <summary className="flex min-h-14 cursor-pointer items-center px-5 text-base font-medium text-ink">
        יש לך קישור הזמנה?
      </summary>
      <form action={action} className="flex flex-col gap-3 border-t border-divider px-5 py-4" noValidate>
        <p className="text-sm text-ink-soft">אפשר להדביק כאן את הקישור שקיבלת, ולהצטרף לאירוע.</p>
        {state.error && (
          <p role="alert" className="rounded-xl bg-danger-bg px-3.5 py-3 text-sm text-danger">
            {state.error}
          </p>
        )}
        <Field label="קישור הזמנה" name="link" dir="ltr" className="text-right" />
        <SubmitButton pendingText="פותח..." size="small">
          המשך
        </SubmitButton>
      </form>
    </details>
  );
}
