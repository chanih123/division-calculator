import { describe, expect, test } from "vitest";
import { loginUrlFor, safeNextPath } from "./redirect";

describe("safeNextPath", () => {
  test.each(["/", "/events", "/join/abc-123", "/join/abc?x=1&y=2"])("keeps %j", (p) => {
    expect(safeNextPath(p)).toBe(p);
  });

  test.each([
    null,
    undefined,
    "",
    "events",
    "//evil.com",
    "/\\evil.com",
    "https://evil.com",
    "javascript:alert(1)",
    "/\t/evil.com",
    "/\n/evil.com",
  ])("falls back to / for %j", (p) => {
    expect(safeNextPath(p)).toBe("/");
  });
});

describe("loginUrlFor", () => {
  test("encodes the original path and query", () => {
    expect(loginUrlFor("/join/abc?x=1")).toBe("/login?next=%2Fjoin%2Fabc%3Fx%3D1");
  });

  test("home needs no next", () => {
    expect(loginUrlFor("/")).toBe("/login");
  });
});
