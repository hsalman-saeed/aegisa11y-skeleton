// @vitest-environment jsdom
import { AUTOMATION_CEILING, MAX_SNIPPET_CHARS } from "@aegis/a11y-core";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { auditSnippet, sanitiseSnippet, wcagCriteria } from "./snippet-audit";

const ADDRESS = /(?:https?:|javascript:|data:|blob:|\/\/)/i;
/** A value a browser could load or run: a scheme address or a protocol-relative one. */
const LOADABLE = /(?:^\s*(?:javascript|data|blob|vbscript|file|ftp):)|:\/\/|^\s*\/\//i;

const everyAttribute = (root: HTMLElement): Attr[] => [...root.querySelectorAll("*")].flatMap((e) => [...e.attributes]);

describe("snippet sanitiser", () => {
  it("removes scripts, handlers, styles that load files and every address", () => {
    const { root, removed } = sanitiseSnippet(
      `<script>alert(1)</script><img src="https://x.example/a.png" onerror="x()"><a href="javascript:x()">Go</a>` +
        `<div style="background:url(https://x.example/b.png)">B</div><iframe src="https://x.example"></iframe><svg><use href="https://x.example/s.svg#a"></use></svg>`,
    );
    expect(root.querySelector("script, iframe")).toBeNull();
    expect(root.querySelector("a")?.getAttribute("href")).toBe("#");
    expect(everyAttribute(root).some((a) => a.name.startsWith("on") || ADDRESS.test(a.value))).toBe(false);
    expect(removed).toEqual(expect.arrayContaining(["script element", "iframe element", "event handler attribute", "address or resource attribute", "style that loads a resource"]));
  });

  it("counts inline outline overrides that hide focus", () => {
    expect(sanitiseSnippet(`<button style="outline: none">A</button><a href="#" style="outline:0">B</a>`).inlineFocusOverrides).toBe(2);
  });

  it("never keeps a script or an address for any generated attribute", () => {
    const value = fc.oneof(fc.string(), fc.constantFrom("https://x.example", "//x.example", "javascript:x()", "data:text/html,x", "url(https://x.example)"));
    const name = fc.constantFrom("src", "href", "srcset", "style", "onclick", "onload", "action", "formaction", "poster", "title", "alt", "data-x");
    const tag = fc.constantFrom("a", "img", "div", "form", "button", "video", "script", "iframe", "object");
    fc.assert(
      fc.property(tag, name, value, (t, n, v) => {
        const doc = document.implementation.createHTMLDocument("");
        const element = doc.createElement(t);
        element.setAttribute(n, v);
        const { root } = sanitiseSnippet(element.outerHTML);
        expect(root.querySelector("script, iframe, object")).toBeNull();
        for (const attribute of everyAttribute(root)) {
          expect(attribute.name.startsWith("on")).toBe(false);
          if (attribute.name === "href") expect(attribute.value).toBe("#");
          else if (["src", "srcset", "action", "formaction", "poster"].includes(attribute.name)) throw new Error(`kept ${attribute.name}`);
          else expect(LOADABLE.test(attribute.value)).toBe(false);
          if (attribute.name === "style") expect(/url\s*\(/i.test(attribute.value)).toBe(false);
        }
      }),
      { numRuns: 300 },
    );
  });

  it("turns axe WCAG tags into criteria numbers", () => {
    expect(wcagCriteria(["wcag2a", "wcag111", "wcag143", "wcag2411", "best-practice"])).toEqual(["1.1.1", "1.4.3", "2.4.11"]);
  });
});

describe("snippet audit", () => {
  it("refuses a snippet over the limit without running anything", async () => {
    const result = await auditSnippet("x".repeat(MAX_SNIPPET_CHARS + 1));
    expect(result).toMatchObject({ ok: false, coverageNote: AUTOMATION_CEILING });
  });

  it("reports an image without a text alternative and leaves nothing in the page", async () => {
    const result = await auditSnippet(`<img src="https://x.example/a.png">`);
    expect(result.ok).toBe(true);
    expect(result.coverageNote).toBe(AUTOMATION_CEILING);
    expect((result["violations"] as { id: string }[]).map((v) => v.id)).toContain("image-alt");
    expect(document.querySelector("[data-snippet-audit]")).toBeNull();
  });
});
