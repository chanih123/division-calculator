"use client";

import { useActionState, useState } from "react";
import { useClosePanel } from "./panel-context";
import { SubmitButton } from "./submit-button";

export interface ActionState {
  error?: string;
  /** Per-field messages, keyed by the field name. */
  fieldErrors?: Record<string, string>;
  /** Shown after a successful save that stays on the same page. */
  saved?: boolean;
  /** Values to refill after an error. */
  values?: Record<string, string>;
}

export type FormAction = (prev: ActionState, formData: FormData) => Promise<ActionState>;

/** A form bound to a server action, with an error line and a primary submit button. */
export function ActionForm({
  action,
  hidden,
  submitText,
  pendingText = "שומר...",
  className = "flex flex-col gap-3",
  size = "small",
  closeOnSuccess = false,
  children,
}: {
  action: FormAction;
  hidden?: Record<string, string>;
  submitText: string;
  pendingText?: string;
  className?: string;
  size?: "primary" | "small";
  /** Close the panel this form is in (see Panel) after a successful save. */
  closeOnSuccess?: boolean;
  children: React.ReactNode;
}) {
  const closePanel = useClosePanel();
  const [state, formAction] = useActionState<ActionState, FormData>(async (prev, formData) => {
    const result = await action(prev, formData);
    if (closeOnSuccess && result.saved && !result.error) closePanel?.();
    return result;
  }, {});
  return (
    <form action={formAction} className={className} noValidate>
      {Object.entries(hidden ?? {}).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      {state.error && (
        <p role="alert" className="rounded-xl bg-danger-bg px-3.5 py-3 text-sm text-danger">
          {state.error}
        </p>
      )}
      {children}
      <SubmitButton pendingText={pendingText} size={size}>
        {submitText}
      </SubmitButton>
      {state.saved && !state.error && !closeOnSuccess && <p className="text-sm text-done-text">נשמר</p>}
    </form>
  );
}

/**
 * A button that asks for confirmation before running a server action.
 * First click shows the message with "אישור" and "ביטול"; the action runs only on "אישור".
 */
export function ConfirmButton({
  action,
  hidden,
  label,
  message,
  confirmText = "אישור",
  danger = false,
}: {
  action: FormAction;
  hidden: Record<string, string>;
  label: string;
  message: string;
  confirmText?: string;
  danger?: boolean;
}) {
  const [asking, setAsking] = useState(false);
  const closePanel = useClosePanel();
  const [state, formAction, pending] = useActionState<ActionState, FormData>(async (prev, formData) => {
    const result = await action(prev, formData);
    // Done: go back to the plain button, and close the panel this button is in.
    // On an error the question stays open, with the error shown.
    if (!result.error) {
      setAsking(false);
      closePanel?.();
    }
    return result;
  }, {});

  if (!asking) {
    return (
      <div className="flex flex-col gap-2">
        <button
          type="button"
          onClick={() => setAsking(true)}
          className={`min-h-11 rounded-2xl px-4 text-sm font-medium ${
            danger ? "bg-danger-bg text-danger" : "bg-tint text-link"
          }`}
        >
          {label}
        </button>
        {state.error && (
          <p role="alert" className="text-sm text-danger">
            {state.error}
          </p>
        )}
      </div>
    );
  }

  return (
    <form action={formAction} className="flex flex-col gap-3 rounded-2xl bg-background p-3.5">
      {Object.entries(hidden).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <p className="text-sm text-ink">{message}</p>
      {state.error && (
        <p role="alert" className="rounded-xl bg-danger-bg px-3.5 py-3 text-sm text-danger">
          {state.error}
        </p>
      )}
      <div className="flex gap-2">
        <button
          type="submit"
          disabled={pending}
          className={`min-h-11 flex-1 rounded-2xl text-sm font-bold disabled:opacity-60 ${
            danger ? "bg-danger text-white" : "bg-primary text-on-primary"
          }`}
        >
          {pending ? "רגע..." : confirmText}
        </button>
        <button
          type="button"
          onClick={() => setAsking(false)}
          className="min-h-11 flex-1 rounded-2xl bg-tint text-sm font-medium text-link"
        >
          ביטול
        </button>
      </div>
    </form>
  );
}
