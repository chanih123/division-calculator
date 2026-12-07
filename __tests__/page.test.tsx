import { afterEach, expect, test, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";

// Vitest globals are off, so Testing Library does not clean up by itself.
afterEach(cleanup);

// The logout action pulls in server-only modules; the test only needs the markup.
vi.mock("../app/(auth)/actions", () => ({ logOut: vi.fn() }));
vi.mock("../app/event/actions", () => ({ openInvite: vi.fn() }));

import { HomeContent } from "../app/home-content";
import type { EventListItem } from "../lib/events/types";

const event = (over: Partial<EventListItem>): EventListItem => ({
  id: "e1",
  name: "סופ\"ש בצפון",
  status: "open",
  createdAt: "2026-12-01T10:00:00Z",
  myUnitName: "משפחת כהן",
  myHeadcount: 4,
  participantCount: 3,
  organizerNames: ["נועה"],
  expenseCount: 3,
  myBalance: -8_000,
  ...over,
});

test("home shows a greeting, a logout button and a new-event button", () => {
  render(<HomeContent name="דנה" events={[]} />);
  expect(screen.getByRole("heading", { level: 1, name: "שלום, דנה" })).toBeDefined();
  expect(screen.getByRole("button", { name: "יציאה" })).toBeDefined();
  expect(screen.getByRole("link", { name: "אירוע חדש" }).getAttribute("href")).toBe("/event/new");
});

test("home has a place to paste an invite link", () => {
  render(<HomeContent name="דנה" events={[]} />);
  expect(screen.getByText("יש לך קישור הזמנה?")).toBeDefined();
});

test("home splits events into open and previous ones", () => {
  render(
    <HomeContent
      name="דנה"
      events={[
        event({}),
        event({ id: "e2", name: "יום הולדת", status: "closed" }),
        event({ id: "e3", name: "פיקניק", status: "completed" }),
      ]}
    />,
  );
  expect(screen.getByRole("heading", { level: 2, name: "אירועים פתוחים" })).toBeDefined();
  expect(screen.getByRole("heading", { level: 2, name: "אירועים קודמים" })).toBeDefined();
  expect(screen.getByRole("link", { name: /סופ"ש בצפון/ }).getAttribute("href")).toBe("/event/e1");
  expect(screen.getByText("הושלם")).toBeDefined();
  expect(screen.getByText("סגור")).toBeDefined();
});

test("the word for a payment unit on screen is user, never unit", () => {
  const { container } = render(<HomeContent name="דנה" events={[event({})]} />);
  expect(container.textContent).toContain("3 משתמשים");
  expect(container.textContent).not.toContain("יחידה");
  expect(container.textContent).not.toContain("יחידות");
});

test("an open event shows my balance and the number of expenses, as in the design", () => {
  const { container } = render(
    <HomeContent
      name="נועה"
      events={[
        event({}),
        event({ id: "e2", name: "ארוחה", myUnitName: "משפחת לוי", myBalance: 60_000, expenseCount: 1 }),
        event({ id: "e3", name: "פיקניק", myUnitName: "משפחת מזרחי", myBalance: 0, expenseCount: 0 }),
      ]}
    />,
  );
  expect(container.textContent).toContain("3 משתמשים · 3 הוצאות");
  expect(container.textContent).toContain("1 הוצאה");
  expect(screen.getByText("חייב 80 ₪")).toBeDefined();
  expect(screen.getByText("מגיע לו 600 ₪")).toBeDefined();
  expect(screen.getByText("מאוזן")).toBeDefined();
});
