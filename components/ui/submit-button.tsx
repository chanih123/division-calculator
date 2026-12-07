"use client";

import { useFormStatus } from "react-dom";

// Primary button: 54px, light blue background with dark blue text.
// "small" is for buttons inside list rows (still 44px high).
export function SubmitButton({
  children,
  pendingText,
  size = "primary",
}: {
  children: React.ReactNode;
  pendingText: string;
  size?: "primary" | "small";
}) {
  const { pending } = useFormStatus();
  const sizing = size === "small" ? "min-h-11 px-5 text-sm" : "h-[54px] text-base";
  return (
    <button
      type="submit"
      disabled={pending}
      className={`rounded-2xl bg-primary font-bold text-on-primary disabled:opacity-60 ${sizing}`}
    >
      {pending ? pendingText : children}
    </button>
  );
}
