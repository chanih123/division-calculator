"use client";

import { useFormStatus } from "react-dom";

// Primary button: 54px, light blue background with dark blue text.
export function SubmitButton({ children, pendingText }: { children: React.ReactNode; pendingText: string }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="h-[54px] rounded-2xl bg-primary text-base font-bold text-on-primary disabled:opacity-60"
    >
      {pending ? pendingText : children}
    </button>
  );
}
