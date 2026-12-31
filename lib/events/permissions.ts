import type { EventStatus } from "./types";

export interface UnitActor {
  isOrganizer: boolean;
  /** The signed-in user is connected to this unit. */
  isMember: boolean;
  status: EventStatus;
}

/**
 * What the signed-in user may do with one unit. Mirrors the database rules
 * (the database is the real enforcement; this only decides which buttons to show).
 */
export function unitPermissions(actor: UnitActor, unit: { memberCount: number; hasExpenses?: boolean }) {
  const open = actor.status === "open";
  return {
    editHeadcount: open && (actor.isOrganizer || actor.isMember),
    editName: open && actor.isOrganizer,
    editPaymentPhone: actor.isOrganizer || actor.isMember,
    delete: open && actor.isOrganizer && unit.memberCount === 0 && !unit.hasExpenses,
    leave: actor.isMember,
    removeMembers: actor.isOrganizer,
  };
}

export function eventPermissions(actor: { isOrganizer: boolean; status: EventStatus }) {
  const open = actor.status === "open";
  return {
    addUnit: open && actor.isOrganizer,
    changeSplitMethod: open && actor.isOrganizer,
    manageOrganizers: actor.isOrganizer,
    rotateInvite: actor.isOrganizer,
    close: open && actor.isOrganizer,
    reopen: !open && actor.isOrganizer,
    /** The WhatsApp summary to every participant, from the settlement report. */
    sendSummary: !open && actor.isOrganizer,
  };
}

/**
 * What the signed-in user may do with one transfer in the settlement report.
 * Mirrors mark_transfer() / unmark_transfer() in the database: a member of the
 * paying unit, or an organizer. Reminders are for organizers only.
 */
export function transferPermissions(
  actor: { isOrganizer: boolean; myUnitId: string | null; status: EventStatus },
  transfer: { from: string },
) {
  const payerOrOrganizer = actor.isOrganizer || (actor.myUnitId !== null && actor.myUnitId === transfer.from);
  return {
    mark: actor.status === "closed" && payerOrOrganizer,
    unmark: actor.status !== "open" && payerOrOrganizer,
    remind: actor.status === "closed" && actor.isOrganizer,
  };
}
