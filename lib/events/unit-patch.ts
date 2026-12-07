import { eventMessages } from "./messages";
import { parseHeadcount, parseOptionalPhone, validateUnitName } from "./validation";

export type UnitPatchInput = { headcount?: string; unitName?: string; phone?: string };
export type UnitPatchResult =
  | { ok: true; patch: Record<string, unknown> }
  | { ok: false; error: string };

/**
 * One edit form saves every field together. Only the fields that were sent are changed
 * (a user who may edit only some of them is shown only those).
 */
export function buildUnitPatch(input: UnitPatchInput): UnitPatchResult {
  const patch: Record<string, unknown> = {};

  if (input.unitName !== undefined) {
    const error = validateUnitName(input.unitName);
    if (error) return { ok: false, error };
    patch.name = input.unitName.trim();
  }
  if (input.headcount !== undefined) {
    const headcount = parseHeadcount(input.headcount);
    if (headcount === null) return { ok: false, error: eventMessages.headcountInvalid };
    patch.headcount = headcount;
  }
  if (input.phone !== undefined) {
    const phone = parseOptionalPhone(input.phone);
    if (phone === null) return { ok: false, error: eventMessages.phoneInvalid };
    patch.payment_phone = phone || null;
  }

  return Object.keys(patch).length === 0 ? { ok: false, error: eventMessages.generic } : { ok: true, patch };
}
