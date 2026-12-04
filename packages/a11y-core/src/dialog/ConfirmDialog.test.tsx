// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import { ConfirmDialog } from "./ConfirmDialog";

afterEach(cleanup);

const setup = (onConfirm: () => void = () => undefined) =>
  render(
    <ConfirmDialog
      triggerLabel="Clear my data"
      title="Clear your data on this device?"
      description="This removes your saved draft and reports from this browser."
      confirmLabel="Clear my data now"
      onConfirm={onConfirm}
    />,
  );

describe("ConfirmDialog", () => {
  it("opens a labelled, described modal dialog with focus on the safe choice", async () => {
    const user = userEvent.setup();
    setup();
    await user.click(screen.getByRole("button", { name: "Clear my data" }));
    const dialog = screen.getByRole("dialog", { name: "Clear your data on this device?" });
    expect(dialog.getAttribute("aria-describedby")).toBeTruthy();
    expect(document.getElementById(dialog.getAttribute("aria-describedby") ?? "")?.textContent).toContain("removes your saved draft");
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Cancel" }));
  });

  it("traps focus inside while open", async () => {
    const user = userEvent.setup();
    setup();
    await user.click(screen.getByRole("button", { name: "Clear my data" }));
    const dialog = screen.getByRole("dialog");
    for (let i = 0; i < 5; i += 1) {
      await user.tab();
      expect(dialog.contains(document.activeElement)).toBe(true);
    }
  });

  it("closes on Escape and returns focus to the trigger", async () => {
    const user = userEvent.setup();
    setup();
    const trigger = screen.getByRole("button", { name: "Clear my data" });
    await user.click(trigger);
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it("confirms once, closes, and returns focus to the trigger", async () => {
    const user = userEvent.setup();
    let calls = 0;
    setup(() => {
      calls += 1;
    });
    const trigger = screen.getByRole("button", { name: "Clear my data" });
    await user.click(trigger);
    await user.click(screen.getByRole("button", { name: "Clear my data now" }));
    expect(calls).toBe(1);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });
});
