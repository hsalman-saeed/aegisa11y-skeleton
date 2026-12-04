// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { characterCounter } from "../constants/copy";
import { CheckboxGroupField } from "./CheckboxGroupField";
import { DateTimeField } from "./DateTimeField";
import { SelectField } from "./SelectField";
import { TextAreaField } from "./TextAreaField";
import { TextField } from "./TextField";

afterEach(cleanup);

const describedIds = (element: HTMLElement): string[] =>
  (element.getAttribute("aria-describedby") ?? "").split(" ").filter(Boolean);

describe("TextField", () => {
  it("binds the visible label to the input", () => {
    render(<TextField label="Location" name="location" />);
    const input = screen.getByLabelText("Location");
    expect(input.tagName).toBe("INPUT");
    const label = document.querySelector("label");
    expect(label?.getAttribute("for")).toBe(input.id);
    expect(input.id.length).toBeGreaterThan(0);
  });

  it("links hint and error with aria-describedby and marks the input invalid", () => {
    render(<TextField label="Email" name="email" id="email" hint="We only use this for updates" error="Enter an email address in the correct format" />);
    const input = screen.getByLabelText("Email");
    expect(describedIds(input)).toEqual(["email-hint", "email-error"]);
    expect(document.getElementById("email-hint")?.textContent).toBe("We only use this for updates");
    expect(document.getElementById("email-error")?.textContent).toBe("Error: Enter an email address in the correct format");
    expect(input.getAttribute("aria-invalid")).toBe("true");
  });

  it("has no aria-invalid or describedby when there is nothing to describe", () => {
    render(<TextField label="Name" name="name" />);
    const input = screen.getByLabelText("Name");
    expect(input.hasAttribute("aria-invalid")).toBe(false);
    expect(input.hasAttribute("aria-describedby")).toBe(false);
  });

  it("shows a live character counter that updates while typing", async () => {
    const user = userEvent.setup();
    const counter = (used: number) => characterCounter(used, 10);
    render(<TextField label="Location" name="location" id="loc" maxLength={10} counterText={counter} />);
    const input = screen.getByLabelText("Location");
    const counterEl = document.getElementById("loc-counter");
    expect(counterEl?.getAttribute("aria-live")).toBe("polite");
    expect(describedIds(input)).toContain("loc-counter");
    expect(counterEl?.textContent).toBe("0 of 10 characters");
    await user.type(input, "Elm Street");
    expect(counterEl?.textContent).toBe("10 of 10 characters");
    await user.type(input, "!");
    expect(counterEl?.textContent).toBe("11 of 10 characters (too many)");
  });

  it("works as a controlled field", async () => {
    const user = userEvent.setup();
    function Controlled() {
      const [value, setValue] = useState("A");
      return <TextField label="Controlled" name="c" value={value} onChange={setValue} />;
    }
    render(<Controlled />);
    const input = screen.getByLabelText<HTMLInputElement>("Controlled");
    await user.type(input, "B");
    expect(input.value).toBe("AB");
  });

  it("refuses an empty label", () => {
    expect(() => render(<TextField label="  " name="x" />)).toThrow(/non-empty visible label/);
  });
});

describe("TextAreaField", () => {
  it("binds its label and counter", async () => {
    const user = userEvent.setup();
    render(<TextAreaField label="Description" name="d" id="desc" maxLength={20} counterText={(n) => characterCounter(n, 20)} />);
    const area = screen.getByLabelText("Description");
    expect(area.tagName).toBe("TEXTAREA");
    await user.type(area, "abc");
    expect(document.getElementById("desc-counter")?.textContent).toBe("3 of 20 characters");
  });

  it("refuses an empty label", () => {
    expect(() => render(<TextAreaField label="" name="x" />)).toThrow();
  });
});

describe("SelectField", () => {
  it("binds its label, links its error and offers the options", async () => {
    const user = userEvent.setup();
    render(
      <SelectField
        label="Category"
        name="category"
        id="category"
        error="Select a category"
        options={[
          { value: "a", label: "Alpha" },
          { value: "b", label: "Beta" },
        ]}
      />,
    );
    const select = screen.getByLabelText<HTMLSelectElement>("Category");
    expect(select.tagName).toBe("SELECT");
    expect(describedIds(select)).toEqual(["category-error"]);
    expect(select.getAttribute("aria-invalid")).toBe("true");
    expect(select.options).toHaveLength(3);
    await user.selectOptions(select, "b");
    expect(select.value).toBe("b");
  });
});

describe("CheckboxGroupField", () => {
  it("groups the options under a legend and keeps option order", async () => {
    const user = userEvent.setup();
    const seen: string[][] = [];
    render(
      <CheckboxGroupField
        label="Communication"
        name="needs"
        id="needs"
        hint="Choose any that apply"
        onChange={(v) => seen.push(v)}
        options={[
          { value: "one", label: "First option" },
          { value: "two", label: "Second option" },
        ]}
      />,
    );
    const group = screen.getByRole("group", { name: "Communication" });
    expect(describedIds(group)).toEqual(["needs-hint"]);
    await user.click(screen.getByLabelText("Second option"));
    await user.click(screen.getByLabelText("First option"));
    expect(seen).toEqual([["two"], ["one", "two"]]);
    await user.click(screen.getByLabelText("Second option"));
    expect(seen.at(-1)).toEqual(["one"]);
  });
});

describe("DateTimeField", () => {
  it("labels both parts and reports the combined value", async () => {
    const user = userEvent.setup();
    const seen: { date: string; time: string }[] = [];
    render(<DateTimeField label="When did you notice it?" name="noticed" id="noticed" onChange={(v) => seen.push(v)} />);
    expect(screen.getByRole("group", { name: "When did you notice it?" })).toBeTruthy();
    const date = screen.getByLabelText<HTMLInputElement>("Date");
    const time = screen.getByLabelText<HTMLInputElement>("Time");
    expect(date.id).toBe("noticed");
    expect(time.id).toBe("noticed-time");
    await user.type(date, "2026-12-01");
    await user.type(time, "09:30");
    expect(seen.at(-1)).toEqual({ date: "2026-12-01", time: "09:30" });
  });
});
