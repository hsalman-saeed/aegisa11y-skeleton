// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import { Button } from "../button/Button";
import { useRouter } from "../router/Router";
import { AegisRoot } from "./AegisRoot";
import { PageShell, SKIP_LINK_TEXT } from "./PageShell";

afterEach(cleanup);

function Pages() {
  const { path } = useRouter();
  const title = path === "/" ? "Home" : "Status";
  return (
    <PageShell title={title} siteName="Demo site" nav={[{ to: "/", label: "Home" }, { to: "/status", label: "Status" }]} footer={<p>Footer text</p>}>
      <h1>{title}</h1>
      <Button>Inside main</Button>
    </PageShell>
  );
}

describe("PageShell", () => {
  it("puts the skip link first in the tab order and targets main", async () => {
    const user = userEvent.setup();
    render(
      <AegisRoot theme="civic" initialPath="/">
        <Pages />
      </AegisRoot>,
    );
    await user.tab();
    const skip = screen.getByRole("link", { name: SKIP_LINK_TEXT });
    expect(document.activeElement).toBe(skip);
    expect(skip.getAttribute("href")).toBe("#main-content");
    const main = screen.getByRole("main");
    expect(main.id).toBe("main-content");
    expect(main.getAttribute("tabindex")).toBe("-1");
  });

  it("renders the banner, navigation, main and footer landmarks", () => {
    render(
      <AegisRoot theme="civic" initialPath="/">
        <Pages />
      </AegisRoot>,
    );
    expect(screen.getByRole("banner")).toBeTruthy();
    expect(screen.getByRole("navigation", { name: "Main" })).toBeTruthy();
    expect(screen.getByRole("main")).toBeTruthy();
    expect(screen.getByRole("contentinfo").textContent).toContain("Footer text");
  });

  it("sets a unique document title and the theme", () => {
    render(
      <AegisRoot theme="clinic" initialPath="/">
        <Pages />
      </AegisRoot>,
    );
    expect(document.title).toBe("Home – Demo site");
    expect(document.documentElement.dataset["theme"]).toBe("clinic");
  });

  it("marks the current page and moves focus to the new heading after navigation", async () => {
    const user = userEvent.setup();
    render(
      <AegisRoot theme="civic" initialPath="/">
        <Pages />
      </AegisRoot>,
    );
    const nav = screen.getByRole("navigation", { name: "Main" });
    const homeLink = nav.querySelector('a[href="/"]');
    expect(homeLink?.getAttribute("aria-current")).toBe("page");
    await user.click(screen.getByRole("link", { name: "Status" }));
    expect(document.title).toBe("Status – Demo site");
    expect(document.activeElement).toBe(screen.getByRole("heading", { level: 1, name: "Status" }));
    expect(nav.querySelector('a[href="/status"]')?.getAttribute("aria-current")).toBe("page");
  });

  it("refuses an empty title", () => {
    expect(() =>
      render(
        <AegisRoot theme="civic" initialPath="/">
          <PageShell title=" " siteName="Demo">
            <p>x</p>
          </PageShell>
        </AegisRoot>,
      ),
    ).toThrow(/non-empty title/);
  });
});
