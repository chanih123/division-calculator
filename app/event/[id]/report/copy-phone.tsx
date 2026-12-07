"use client";

import { useState } from "react";
import { CheckIcon, CopyIcon } from "@/components/ui/icons";
import { formatPhone } from "@/lib/events/units";

/** The receiver's payment phone with a copy button, for pasting into Bit or PayBox. */
export function CopyPhone({ phone }: { phone: string }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(phone);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // Clipboard is blocked: the number is on screen to copy by hand.
      setCopied(false);
    }
  }

  return (
    <div className="flex items-center justify-between gap-3 rounded-2xl bg-background p-2 ps-4">
      <span dir="ltr" className="text-base text-ink">
        {formatPhone(phone)}
      </span>
      <button
        type="button"
        onClick={copy}
        className="flex min-h-11 items-center gap-2 rounded-xl bg-white px-4 text-sm font-medium text-link"
      >
        {copied ? <CheckIcon width={18} height={18} /> : <CopyIcon width={18} height={18} />}
        {copied ? "הועתק" : "העתקה"}
      </button>
    </div>
  );
}
