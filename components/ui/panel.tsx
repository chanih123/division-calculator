"use client";

import { useState } from "react";
import { ClosePanelContext } from "./panel-context";

/**
 * A card that opens and closes by its title. Forms inside it can close it after
 * a successful save (ActionForm with closeOnSuccess, ConfirmButton).
 */
export function Panel({ title, children }: { title: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <details
      open={open}
      onToggle={(e) => setOpen(e.currentTarget.open)}
      className="rounded-[16px] bg-white"
    >
      <summary className="flex min-h-14 cursor-pointer items-center px-5 text-base font-bold text-ink">{title}</summary>
      <div className="flex flex-col gap-4 border-t border-divider px-5 py-4">
        <ClosePanelContext.Provider value={() => setOpen(false)}>{children}</ClosePanelContext.Provider>
      </div>
    </details>
  );
}
