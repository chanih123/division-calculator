import type { EventStatus } from "@/lib/events/types";

/**
 * What the signed-in user may do with expenses. Mirrors the database rules
 * (Row Level Security is the real enforcement; this only decides which buttons to show).
 */
export function expensePermissions(
  actor: { userId: string; isOrganizer: boolean; status: EventStatus },
  expense?: { createdBy: string },
) {
  const open = actor.status === "open";
  const mineOrOrganizer = !!expense && (actor.isOrganizer || expense.createdBy === actor.userId);
  return {
    add: open,
    edit: open && mineOrOrganizer,
    delete: open && mineOrOrganizer,
  };
}
