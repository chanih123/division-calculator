// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
  generateTempPassword,
  isSiteAdmin,
  mustChangePassword,
  validatePasswordChange,
} from "./account";
import { MIN_PASSWORD_LENGTH, messages } from "./messages";

describe("account flags", () => {
  it("only an explicit true counts", () => {
    expect(isSiteAdmin({ site_admin: true })).toBe(true);
    expect(isSiteAdmin({ site_admin: "true" })).toBe(false);
    expect(isSiteAdmin({})).toBe(false);
    expect(isSiteAdmin(undefined)).toBe(false);
    expect(mustChangePassword({ must_change_password: true })).toBe(true);
    expect(mustChangePassword({ must_change_password: false })).toBe(false);
    expect(mustChangePassword(null)).toBe(false);
  });
});

describe("generateTempPassword", () => {
  it("is long enough, readable and different every time", () => {
    const a = generateTempPassword();
    const b = generateTempPassword();
    expect(a).toHaveLength(10);
    expect(a.length).toBeGreaterThanOrEqual(MIN_PASSWORD_LENGTH);
    expect(a).toMatch(/^[a-km-zA-HJ-NP-Z2-9]+$/);
    expect(a).not.toBe(b);
  });
});

describe("validatePasswordChange", () => {
  const ok = { currentPassword: "temp-1234", newPassword: "my-new-pass", confirmPassword: "my-new-pass" };

  it("accepts a valid change", () => {
    expect(validatePasswordChange(ok)).toEqual({});
  });

  it("requires the current password", () => {
    expect(validatePasswordChange({ ...ok, currentPassword: "" }).currentPassword).toBe(messages.passwordRequired);
  });

  it("checks the new password's length, that it is new, and the confirmation", () => {
    expect(validatePasswordChange({ ...ok, newPassword: "short", confirmPassword: "short" }).newPassword).toBe(
      messages.passwordTooShort,
    );
    expect(
      validatePasswordChange({ ...ok, newPassword: ok.currentPassword, confirmPassword: ok.currentPassword }).newPassword,
    ).toBe(messages.passwordSameAsCurrent);
    expect(validatePasswordChange({ ...ok, confirmPassword: "other-pass" }).confirmPassword).toBe(
      messages.passwordMismatch,
    );
  });
});
