"use client";

import { createContext, useContext } from "react";

/**
 * A panel (such as the edit panel of a user) provides a way to close itself.
 * Buttons inside it call it after their action succeeds, so the panel does not stay open.
 */
export const ClosePanelContext = createContext<(() => void) | null>(null);

export function useClosePanel(): (() => void) | null {
  return useContext(ClosePanelContext);
}
