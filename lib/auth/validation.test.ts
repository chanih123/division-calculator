import { describe, expect, test } from "vitest";
import { messages } from "./messages";
import { validateLogin, validateSignUp } from "./validation";

const valid = { name: "דנה", phone: "050-1234567", password: "abcd1234", confirmPassword: "abcd1234" };

describe("validateSignUp", () => {
  test("valid input has no errors", () => {
    expect(validateSignUp(valid)).toEqual({});
  });

  test("empty name", () => {
    expect(validateSignUp({ ...valid, name: "  " }).name).toBe(messages.nameRequired);
  });

  test("name too long", () => {
    expect(validateSignUp({ ...valid, name: "א".repeat(61) }).name).toBe(messages.nameTooLong);
  });

  test("empty and invalid phone", () => {
    expect(validateSignUp({ ...valid, phone: "" }).phone).toBe(messages.phoneRequired);
    expect(validateSignUp({ ...valid, phone: "123" }).phone).toBe(messages.phoneInvalid);
  });

  test("short password", () => {
    const r = validateSignUp({ ...valid, password: "abc1234", confirmPassword: "abc1234" });
    expect(r.password).toBe(messages.passwordTooShort);
  });

  test("password of exactly the minimum length is accepted", () => {
    expect(validateSignUp({ ...valid, password: "12345678", confirmPassword: "12345678" })).toEqual({});
  });

  test("mismatched confirmation", () => {
    expect(validateSignUp({ ...valid, confirmPassword: "different1" }).confirmPassword).toBe(
      messages.passwordMismatch,
    );
  });
});

describe("validateLogin", () => {
  test("valid", () => {
    expect(validateLogin({ phone: "0501234567", password: "x" })).toEqual({});
  });

  test("missing fields", () => {
    expect(validateLogin({ phone: "", password: "" })).toEqual({
      phone: messages.phoneRequired,
      password: messages.passwordRequired,
    });
  });

  test("does not enforce the minimum length", () => {
    expect(validateLogin({ phone: "0501234567", password: "123" })).toEqual({});
  });
});
