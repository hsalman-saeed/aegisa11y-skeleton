// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { AnnouncerProvider, useAnnounce, type Announce } from "./LiveAnnouncer";

afterEach(cleanup);

let announce: Announce = () => undefined;

function Capture() {
  announce = useAnnounce();
  return null;
}

const setup = () =>
  render(
    <AnnouncerProvider>
      <Capture />
    </AnnouncerProvider>,
  );

describe("LiveAnnouncer", () => {
  it("renders a polite status region and an assertive alert region before any message", () => {
    setup();
    const polite = screen.getByTestId("announcer-polite");
    const assertive = screen.getByTestId("announcer-assertive");
    expect(polite.getAttribute("role")).toBe("status");
    expect(polite.getAttribute("aria-live")).toBe("polite");
    expect(assertive.getAttribute("aria-live")).toBe("assertive");
    expect(polite.textContent).toBe("");
  });

  it("writes polite messages by default and assertive ones on request", () => {
    setup();
    act(() => announce("3 reports shown"));
    expect(screen.getByTestId("announcer-polite").textContent).toBe("3 reports shown");
    act(() => announce("Your held time has expired.", "assertive"));
    expect(screen.getByTestId("announcer-assertive").textContent).toBe("Your held time has expired.");
    expect(screen.getByTestId("announcer-polite").textContent).toBe("3 reports shown");
  });

  it("changes the region text when the same message repeats so it is announced again", () => {
    setup();
    act(() => announce("Saved"));
    const first = screen.getByTestId("announcer-polite").textContent;
    act(() => announce("Saved"));
    const second = screen.getByTestId("announcer-polite").textContent;
    expect(first).not.toBe(second);
    expect(second?.trim()).toBe("Saved");
  });

  it("throws a clear error outside the provider", () => {
    expect(() => render(<Capture />)).toThrow(/AnnouncerProvider/);
  });
});
