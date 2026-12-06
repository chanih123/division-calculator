import { describe, expect, test } from "vitest";
import { normalizeIsraeliPhone, phoneInputToEmail, phoneToInternalEmail } from "./phone";

describe("normalizeIsraeliPhone", () => {
  test.each([
    "050-1234567",
    "0501234567",
    "+972501234567",
    "972501234567",
    "00972501234567",
    "+972-50-123-4567",
    "(050) 123 4567",
    "050.123.4567",
    "‎050-1234567‏",
    "  0501234567  ",
  ])("%j is the same mobile number", (input) => {
    expect(normalizeIsraeliPhone(input)).toEqual({ ok: true, local: "0501234567" });
  });

  test("accepts landline numbers", () => {
    expect(normalizeIsraeliPhone("03-1234567")).toEqual({ ok: true, local: "031234567" });
    expect(normalizeIsraeliPhone("+97248123456")).toEqual({ ok: true, local: "048123456" });
  });

  test.each([
    "",
    "   ",
    "12345",
    "050123456", // mobile too short
    "05012345678", // mobile too long
    "abcdefghij",
    "+15551234567", // not Israeli
    "+972 050 1234567", // extra 0 after the country code
    "0601234567", // 06 is not a valid prefix
    "050+1234567",
    "0111234567",
  ])("%j is invalid", (input) => {
    expect(normalizeIsraeliPhone(input)).toEqual({ ok: false });
  });
});

describe("phoneToInternalEmail", () => {
  test("converts a local number to the internal e-mail", () => {
    expect(phoneToInternalEmail("0501234567")).toBe("972501234567@phone.invalid");
    expect(phoneToInternalEmail("031234567")).toBe("97231234567@phone.invalid");
  });

  test("rejects a number that was not normalized", () => {
    expect(() => phoneToInternalEmail("050-1234567")).toThrow();
    expect(() => phoneToInternalEmail("+972501234567")).toThrow();
  });
});

describe("phoneInputToEmail", () => {
  test("every form of the same number gives the same e-mail", () => {
    const emails = ["050-1234567", "0501234567", "+972501234567", "972501234567"].map((s) => {
      const r = phoneInputToEmail(s);
      return r.ok ? r.email : null;
    });
    expect(new Set(emails)).toEqual(new Set(["972501234567@phone.invalid"]));
  });

  test("returns not ok for an invalid number", () => {
    expect(phoneInputToEmail("12345")).toEqual({ ok: false });
  });
});
