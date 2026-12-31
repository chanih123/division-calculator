"use client";

import { useState } from "react";
import { ChatIcon } from "@/components/ui/icons";

export interface ReminderLink {
  label: string;
  href: string;
}

/**
 * Organizer only: the chat button next to a pending transfer. Opens a button for
 * each recipient; each one opens WhatsApp with the message ready (sending is by hand).
 */
export function ReminderMenu({
  links,
  emptyText,
  label = "תזכורת בוואטסאפ",
}: {
  links: ReminderLink[];
  emptyText: string;
  label?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={label}
        aria-expanded={open}
        className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-tint text-link"
      >
        <ChatIcon />
      </button>
      {open && (
        <div className="order-last flex w-full basis-full flex-col gap-2">
          {links.length === 0 && <p className="text-sm text-ink-soft">{emptyText}</p>}
          {links.map((l) => (
            <a
              key={l.href}
              href={l.href}
              target="_blank"
              rel="noopener noreferrer"
              className="flex min-h-11 items-center justify-center gap-2 rounded-2xl bg-tint px-4 text-sm font-medium text-link"
            >
              <ChatIcon width={18} height={18} />
              {l.label}
            </a>
          ))}
        </div>
      )}
    </>
  );
}
