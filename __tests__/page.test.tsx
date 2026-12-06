import { expect, test, vi } from "vitest";
import { render, screen } from "@testing-library/react";

// The logout action pulls in server-only modules; the test only needs the markup.
vi.mock("../app/(auth)/actions", () => ({ logOut: vi.fn() }));

import { HomeContent } from "../app/home-content";

test("home shows a greeting with the user's name, an empty events section and a logout button", () => {
  render(<HomeContent name="דנה" />);
  expect(screen.getByRole("heading", { level: 1, name: "שלום, דנה" })).toBeDefined();
  expect(screen.getByRole("heading", { level: 2, name: "האירועים שלי" })).toBeDefined();
  expect(screen.getByRole("button", { name: "יציאה" })).toBeDefined();
});
