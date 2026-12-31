import { describe, expect, it } from "vitest";
import { dbErrorMessage } from "./errors";
import { inviteMessage, inviteUrl, parseInviteInput, unitHasRoom, whatsappShareUrl } from "./invite";
import { partitionEvents } from "./list";
import { eventMessages } from "./messages";
import { eventPermissions, transferPermissions, unitPermissions } from "./permissions";
import { formatPhone, totalHeadcount } from "./units";
import { buildUnitPatch } from "./unit-patch";
import type { EventListItem } from "./types";
import {
  parseHeadcount,
  parseOptionalPhone,
  validateEventName,
  validateNewEvent,
  validateUnitForm,
  validateUnitName,
} from "./validation";

describe("validation", () => {
  it("event name: required, trimmed, up to 100 characters", () => {
    expect(validateEventName("   ")).toBe(eventMessages.eventNameRequired);
    expect(validateEventName("x".repeat(101))).toBe(eventMessages.eventNameTooLong);
    expect(validateEventName(" סופ\"ש ")).toBeUndefined();
    expect(validateEventName("x".repeat(100))).toBeUndefined();
  });

  it("unit name: required, up to 60 characters", () => {
    expect(validateUnitName("")).toBe(eventMessages.unitNameRequired);
    expect(validateUnitName("x".repeat(61))).toBe(eventMessages.unitNameTooLong);
    expect(validateUnitName("משפחת כהן")).toBeUndefined();
  });

  it("headcount: whole number 1-100 only", () => {
    expect(parseHeadcount("4")).toBe(4);
    expect(parseHeadcount(" 100 ")).toBe(100);
    for (const bad of ["0", "101", "-1", "2.5", "", "abc", "1e2", "٣"]) {
      expect(parseHeadcount(bad), bad).toBeNull();
    }
  });

  it("optional phone: empty clears, valid is normalized, invalid is null", () => {
    expect(parseOptionalPhone("")).toBe("");
    expect(parseOptionalPhone("050-123 4567")).toBe("0501234567");
    expect(parseOptionalPhone("+972501234567")).toBe("0501234567");
    expect(parseOptionalPhone("123")).toBeNull();
  });

  it("new event form collects every error", () => {
    expect(validateNewEvent({ eventName: "", splitMethod: "x", unitName: "", headcount: "0" })).toEqual({
      eventName: eventMessages.eventNameRequired,
      unitName: eventMessages.unitNameRequired,
      splitMethod: eventMessages.splitMethodInvalid,
      headcount: eventMessages.headcountInvalid,
    });
    expect(
      validateNewEvent({ eventName: "טיול", splitMethod: "equalPerUnit", unitName: "אני", headcount: "1" }),
    ).toEqual({});
    expect(validateUnitForm({ unitName: "א", headcount: "3" })).toEqual({});
    expect(validateUnitForm({ unitName: "", headcount: "x" })).toHaveProperty("headcount");
  });
});

describe("invite link and WhatsApp", () => {
  const token = "11111111-2222-4333-8444-555555555555";

  it("builds the join address without double slashes", () => {
    expect(inviteUrl("https://site.com/", token)).toBe(`https://site.com/join/${token}`);
    expect(inviteUrl("http://localhost:3000", token)).toBe(`http://localhost:3000/join/${token}`);
  });

  it("builds a WhatsApp link with the encoded message", () => {
    const url = inviteUrl("https://site.com", token);
    const link = whatsappShareUrl("סופ\"ש בצפון", url);
    expect(link.startsWith("https://wa.me/?text=")).toBe(true);
    expect(decodeURIComponent(link.slice("https://wa.me/?text=".length))).toBe(
      inviteMessage("סופ\"ש בצפון", url),
    );
    expect(inviteMessage("סופ\"ש בצפון", url)).toContain(url);
  });
});

describe("pasted invite link and free places", () => {
  const token = "11111111-2222-4333-8444-555555555555";

  it("finds the token in a full link, a link with extra text, or a bare token", () => {
    expect(parseInviteInput(`https://site.com/join/${token}`)).toBe(token);
    expect(parseInviteInput(`  http://localhost:3000/join/${token}?x=1 `)).toBe(token);
    expect(parseInviteInput(`הוזמנת! ${token.toUpperCase()}`)).toBe(token);
    expect(parseInviteInput(token)).toBe(token);
  });

  it("returns null when there is no token", () => {
    expect(parseInviteInput("")).toBeNull();
    expect(parseInviteInput("https://site.com/join/abc")).toBeNull();
  });

  it("a user has room only while connected users are fewer than the headcount", () => {
    expect(unitHasRoom({ headcount: 2, memberCount: 0 })).toBe(true);
    expect(unitHasRoom({ headcount: 2, memberCount: 1 })).toBe(true);
    expect(unitHasRoom({ headcount: 2, memberCount: 2 })).toBe(false);
    expect(unitHasRoom({ headcount: 1, memberCount: 1 })).toBe(false);
  });
});

describe("database errors in Hebrew", () => {
  it("maps the known database messages", () => {
    expect(dbErrorMessage({ code: "23505", message: "duplicate key value violates unique constraint" })).toBe(
      eventMessages.unitNameTaken,
    );
    expect(dbErrorMessage({ message: "invalid invite link" })).toBe(eventMessages.invalidInvite);
    expect(dbErrorMessage({ message: "unit is full" })).toBe(eventMessages.unitFull);
    expect(dbErrorMessage({ message: "already a member of a unit in this event" })).toBe(eventMessages.alreadyMember);
    expect(dbErrorMessage({ message: "new units can be added only while the event is open" })).toBe(
      eventMessages.inviteClosed,
    );
    expect(dbErrorMessage({ message: "unit name and headcount can change only while the event is open" })).toBe(
      eventMessages.eventLocked,
    );
    expect(dbErrorMessage({ message: "a unit with connected users cannot be deleted" })).toBe(
      eventMessages.unitHasUsers,
    );
    expect(dbErrorMessage({ code: "23503", message: "violates foreign key constraint" })).toBe(
      eventMessages.unitHasExpenses,
    );
    expect(dbErrorMessage({ message: "an event must keep at least one organizer" })).toBe(
      eventMessages.lastOrganizer,
    );
    expect(dbErrorMessage({ code: "42501", message: "new row violates row-level security policy" })).toBe(
      eventMessages.notAllowed,
    );
    expect(dbErrorMessage({ message: "boom" })).toBe(eventMessages.generic);
  });
});

describe("home list", () => {
  const item = (id: string, status: EventListItem["status"], createdAt: string): EventListItem => ({
    id,
    name: id,
    status,
    createdAt,
    myUnitName: "x",
    myHeadcount: 1,
    participantCount: 1,
    organizerNames: [],
    expenseCount: 0,
    myBalance: 0,
  });

  it("splits open from closed/completed, newest first", () => {
    const { open, previous } = partitionEvents([
      item("a", "open", "2026-01-01"),
      item("b", "closed", "2026-02-01"),
      item("c", "open", "2026-03-01"),
      item("d", "completed", "2026-04-01"),
    ]);
    expect(open.map((e) => e.id)).toEqual(["c", "a"]);
    expect(previous.map((e) => e.id)).toEqual(["d", "b"]);
  });
});

describe("permissions", () => {
  const unit = { memberCount: 0 };

  it("a user edits headcount only in their own unit, an organizer in any, only while open", () => {
    expect(unitPermissions({ isOrganizer: false, isMember: true, status: "open" }, unit).editHeadcount).toBe(true);
    expect(unitPermissions({ isOrganizer: false, isMember: false, status: "open" }, unit).editHeadcount).toBe(false);
    expect(unitPermissions({ isOrganizer: true, isMember: false, status: "open" }, unit).editHeadcount).toBe(true);
    expect(unitPermissions({ isOrganizer: true, isMember: true, status: "closed" }, unit).editHeadcount).toBe(false);
  });

  it("the payment phone stays editable in a closed event for members and organizers", () => {
    expect(unitPermissions({ isOrganizer: false, isMember: true, status: "closed" }, unit).editPaymentPhone).toBe(true);
    expect(unitPermissions({ isOrganizer: true, isMember: false, status: "completed" }, unit).editPaymentPhone).toBe(true);
    expect(unitPermissions({ isOrganizer: false, isMember: false, status: "open" }, unit).editPaymentPhone).toBe(false);
  });

  it("delete: organizer, open, no users, no expenses", () => {
    const org = { isOrganizer: true, isMember: false, status: "open" as const };
    expect(unitPermissions(org, { memberCount: 0 }).delete).toBe(true);
    expect(unitPermissions(org, { memberCount: 1 }).delete).toBe(false);
    expect(unitPermissions(org, { memberCount: 0, hasExpenses: true }).delete).toBe(false);
    expect(unitPermissions({ ...org, isOrganizer: false }, { memberCount: 0 }).delete).toBe(false);
    expect(unitPermissions({ ...org, status: "closed" }, { memberCount: 0 }).delete).toBe(false);
  });

  it("leave for members, remove users and event actions for organizers", () => {
    expect(unitPermissions({ isOrganizer: false, isMember: true, status: "closed" }, unit).leave).toBe(true);
    expect(unitPermissions({ isOrganizer: false, isMember: true, status: "open" }, unit).removeMembers).toBe(false);
    expect(unitPermissions({ isOrganizer: true, isMember: false, status: "open" }, unit).removeMembers).toBe(true);
    expect(eventPermissions({ isOrganizer: true, status: "open" })).toEqual({
      addUnit: true,
      changeSplitMethod: true,
      manageOrganizers: true,
      rotateInvite: true,
      close: true,
      reopen: false,
      sendSummary: false,
    });
    expect(eventPermissions({ isOrganizer: true, status: "closed" }).changeSplitMethod).toBe(false);
    expect(eventPermissions({ isOrganizer: false, status: "open" }).rotateInvite).toBe(false);
  });

  it("only organizers close an open event and reopen a closed or completed one", () => {
    expect(eventPermissions({ isOrganizer: false, status: "open" }).close).toBe(false);
    expect(eventPermissions({ isOrganizer: true, status: "closed" }).close).toBe(false);
    expect(eventPermissions({ isOrganizer: true, status: "closed" }).reopen).toBe(true);
    expect(eventPermissions({ isOrganizer: true, status: "completed" }).reopen).toBe(true);
    expect(eventPermissions({ isOrganizer: false, status: "completed" }).reopen).toBe(false);
  });

  it("only organizers send the summary, once the event is closed or completed", () => {
    expect(eventPermissions({ isOrganizer: true, status: "closed" }).sendSummary).toBe(true);
    expect(eventPermissions({ isOrganizer: true, status: "completed" }).sendSummary).toBe(true);
    expect(eventPermissions({ isOrganizer: false, status: "closed" }).sendSummary).toBe(false);
  });

  it("transfers: the paying unit or an organizer marks and unmarks; reminders for organizers", () => {
    const t = { from: "u1" };
    const payer = { isOrganizer: false, myUnitId: "u1", status: "closed" as const };
    const other = { isOrganizer: false, myUnitId: "u2", status: "closed" as const };
    const organizer = { isOrganizer: true, myUnitId: null, status: "closed" as const };
    expect(transferPermissions(payer, t)).toEqual({ mark: true, unmark: true, remind: false });
    expect(transferPermissions(other, t)).toEqual({ mark: false, unmark: false, remind: false });
    expect(transferPermissions({ isOrganizer: false, myUnitId: null, status: "closed" }, t).mark).toBe(false);
    expect(transferPermissions(organizer, t)).toEqual({ mark: true, unmark: true, remind: true });
    // Completed: nothing to mark, but a mistaken mark can still be cancelled.
    expect(transferPermissions({ ...payer, status: "completed" }, t)).toEqual({ mark: false, unmark: true, remind: false });
    expect(transferPermissions({ ...organizer, status: "open" }, t)).toEqual({ mark: false, unmark: false, remind: false });
  });
});

describe("units helpers", () => {
  it("formats phones and sums headcount", () => {
    expect(formatPhone("0501234567")).toBe("050-1234567");
    expect(formatPhone("031234567")).toBe("03-1234567");
    expect(formatPhone("abc")).toBe("abc");
    expect(totalHeadcount([{ headcount: 6 }, { headcount: 3 }, { headcount: 3 }])).toBe(12);
  });
});

describe("saving all unit fields together", () => {
  it("builds one patch from every field that was sent", () => {
    expect(buildUnitPatch({ unitName: " משפחת כהן ", headcount: "5", phone: "050-123 4567" })).toEqual({
      ok: true,
      patch: { name: "משפחת כהן", headcount: 5, payment_phone: "0501234567" },
    });
  });

  it("changes only the fields that were sent", () => {
    expect(buildUnitPatch({ phone: "0501234567" })).toEqual({ ok: true, patch: { payment_phone: "0501234567" } });
    expect(buildUnitPatch({ headcount: "2" })).toEqual({ ok: true, patch: { headcount: 2 } });
  });

  it("an empty phone clears it", () => {
    expect(buildUnitPatch({ phone: "  " })).toEqual({ ok: true, patch: { payment_phone: null } });
  });

  it("any invalid field rejects the whole save", () => {
    expect(buildUnitPatch({ unitName: "", headcount: "3" })).toEqual({ ok: false, error: eventMessages.unitNameRequired });
    expect(buildUnitPatch({ headcount: "0", phone: "0501234567" })).toEqual({ ok: false, error: eventMessages.headcountInvalid });
    expect(buildUnitPatch({ phone: "12" })).toEqual({ ok: false, error: eventMessages.phoneInvalid });
    expect(buildUnitPatch({})).toEqual({ ok: false, error: eventMessages.generic });
  });
});
