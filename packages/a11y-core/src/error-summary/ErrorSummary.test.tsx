// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { Button } from "../button/Button";
import { CheckboxGroupField } from "../fields/CheckboxGroupField";
import { TextField } from "../fields/TextField";
import { ErrorSummary, type ErrorSummaryItem } from "./ErrorSummary";

afterEach(cleanup);

function DemoForm() {
  const [errors, setErrors] = useState<ErrorSummaryItem[]>([]);
  const [attempt, setAttempt] = useState(0);
  const messageFor = (id: string) => errors.find((e) => e.fieldId === id)?.message;
  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        setAttempt((n) => n + 1);
        setErrors([
          { fieldId: "location", message: "Enter where the problem is" },
          { fieldId: "needs", message: "Choose at least one option" },
        ]);
      }}
    >
      <ErrorSummary errors={errors} focusKey={attempt} />
      <TextField label="Location" name="location" id="location" error={messageFor("location")} />
      <CheckboxGroupField label="Needs" name="needs" id="needs" error={messageFor("needs")} options={[{ value: "a", label: "Option A" }]} />
      <Button type="submit">Continue</Button>
    </form>
  );
}

describe("ErrorSummary", () => {
  it("renders nothing when there are no errors", () => {
    const { container } = render(<ErrorSummary errors={[]} />);
    expect(container.innerHTML).toBe("");
  });

  it("takes focus after a failed submit and lists every error", async () => {
    const user = userEvent.setup();
    render(<DemoForm />);
    await user.click(screen.getByRole("button", { name: "Continue" }));
    const summary = screen.getByRole("region", { name: "There is a problem" });
    expect(document.activeElement).toBe(summary);
    const links = screen.getAllByRole("link");
    expect(links.map((l) => l.textContent)).toEqual(["Enter where the problem is", "Choose at least one option"]);
    expect(links[0]?.getAttribute("href")).toBe("#location");
  });

  it("each link moves focus to its field, or the first control of a group", async () => {
    const user = userEvent.setup();
    render(<DemoForm />);
    await user.click(screen.getByRole("button", { name: "Continue" }));
    await user.click(screen.getByRole("link", { name: "Enter where the problem is" }));
    expect(document.activeElement).toBe(screen.getByLabelText("Location"));
    await user.click(screen.getByRole("link", { name: "Choose at least one option" }));
    expect(document.activeElement).toBe(screen.getByLabelText("Option A"));
  });

  it("takes focus again on a second failed submit with the same errors", async () => {
    const user = userEvent.setup();
    render(<DemoForm />);
    await user.click(screen.getByRole("button", { name: "Continue" }));
    await user.click(screen.getByLabelText("Location"));
    await user.click(screen.getByRole("button", { name: "Continue" }));
    expect(document.activeElement).toBe(screen.getByRole("region", { name: "There is a problem" }));
  });
});
