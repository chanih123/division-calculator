// @vitest-environment node
import { describe, expect, it } from "vitest";
import { isCronRequestAuthorized } from "./auth";

describe("isCronRequestAuthorized", () => {
  const secret = "a-long-random-secret";

  it("accepts the exact bearer secret", () => {
    expect(isCronRequestAuthorized(`Bearer ${secret}`, secret)).toBe(true);
  });

  it("rejects a missing or wrong header", () => {
    expect(isCronRequestAuthorized(null, secret)).toBe(false);
    expect(isCronRequestAuthorized("", secret)).toBe(false);
    expect(isCronRequestAuthorized(secret, secret)).toBe(false);
    expect(isCronRequestAuthorized(`Bearer ${secret}x`, secret)).toBe(false);
    expect(isCronRequestAuthorized("Bearer wrong", secret)).toBe(false);
  });

  it("rejects everything when no secret is configured", () => {
    expect(isCronRequestAuthorized("Bearer ", undefined)).toBe(false);
    expect(isCronRequestAuthorized("Bearer ", "")).toBe(false);
    expect(isCronRequestAuthorized("Bearer undefined", undefined)).toBe(false);
  });
});
