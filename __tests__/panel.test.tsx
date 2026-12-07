import { afterEach, expect, test } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { ActionForm, type ActionState } from "../components/ui/action-form";
import { Panel } from "../components/ui/panel";

afterEach(cleanup);

function renderPanel(result: ActionState) {
  const action = async (): Promise<ActionState> => result;
  const { container } = render(
    <Panel title="משתמש חדש">
      <ActionForm action={action} submitText="הוספה" closeOnSuccess>
        <input name="unitName" defaultValue="משפחת לוי" />
      </ActionForm>
    </Panel>,
  );
  const details = container.querySelector("details")!;
  fireEvent.click(screen.getByText("משתמש חדש"));
  details.open = true;
  fireEvent(details, new Event("toggle"));
  return details;
}

test("the new-user panel closes after a successful add", async () => {
  const details = renderPanel({ saved: true });
  expect(details.open).toBe(true);
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "הוספה" }));
  });
  expect(details.open).toBe(false);
});

test("the panel stays open, with the error, when adding fails", async () => {
  const details = renderPanel({ error: "כבר יש משתמש בשם הזה באירוע" });
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "הוספה" }));
  });
  expect(details.open).toBe(true);
  expect(screen.getByRole("alert").textContent).toBe("כבר יש משתמש בשם הזה באירוע");
});
