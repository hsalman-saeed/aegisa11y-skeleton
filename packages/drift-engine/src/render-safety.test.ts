import { describe, expect, it } from "vitest";
import { RAW_HTML_PROP, checkRenderSafety } from "./render-safety.ts";

const safe = (code: string) => expect(checkRenderSafety(code)).toEqual({ result: "RENDER_SAFE", reasons: [] });
const unsafe = (code: string, reason: RegExp) => {
  const report = checkRenderSafety(code);
  expect(report.result).toBe("NOT_SAFE");
  expect(report.reasons.join(" ")).toMatch(reason);
};

describe("render safety", () => {
  it("allows plain components built from core parts, literals and map", () => {
    safe(
      [
        'import { Button, Notice } from "@aegis/a11y-core";',
        "const items = [\"a\", \"b\"];",
        "export function Demo(props: { title: string }) {",
        "  return (",
        '    <section aria-label="Demo">',
        "      <h2>{props.title}</h2>",
        "      <ul>{items.map((item) => <li key={item}>{item}</li>)}</ul>",
        '      <Notice tone="info">Hello</Notice>',
        '      <Button variant="primary">Save</Button>',
        "    </section>",
        "  );",
        "}",
      ].join("\n"),
    );
  });

  it.each([
    ['import x from "lodash";', /imports "lodash"/],
    ['export * from "@aegis/a11y-core";', /re-exports/],
    ["export const A = () => { fetch('/a'); return null; };", /uses fetch/],
    ["export const A = () => <p>{document.cookie}</p>;", /uses document/],
    ["export const A = () => <p>{window.top}</p>;", /uses window/],
    ["export const A = () => <p>{globalThis.localStorage}</p>;", /uses globalThis/],
    ["export const A = () => <p>{[].constructor}</p>;", /reads constructor/],
    ["export const A = (p: any) => <p>{p[p.k]}</p>;", /computed property/],
    ['export const A = () => <p>{new Date().toString()}</p>;', /new/],
    ["export const A = () => <p>{String.raw`x`}</p>;", /tagged template/],
    [`export const A = () => <div ${RAW_HTML_PROP}={{ __html: "x" }} />;`, new RegExp(RAW_HTML_PROP)],
    ['export const A = () => <iframe srcDoc="x" />;', /<iframe>/],
    ['export const A = () => <script>x</script>;', /<script>/],
    ['export const A = () => <form action="/send">x</form>;', /form with an action/],
    ['export const A = () => <a href="javascript:alert(1)">x</a>;', /web address or script URL/],
    ['export const A = () => <a href="https://example.invalid">x</a>;', /web address/],
    ["export const A = () => <button onClick={() => { console.log(1); }}>x</button>;", /handler has a function body/],
    ['export const A = () => <p>{JSON.parse("1")}</p>;', /not on the allowed list/],
    ['export const A = () => { const m = import("x"); return null; };', /loads code dynamically/],
    ["export const A = (p: object) => <div {...p} />;", /spreads props/],
    ["export const A = () => <p>{setTimeout}</p>;", /uses setTimeout/],
    ["export const A = (", /cannot be parsed/],
  ] as const)("blocks %s", (code, reason) => unsafe(code, reason));

  it("reports every problem once, with its line", () => {
    const report = checkRenderSafety("export const A = () => <p>{fetch}{fetch}</p>;\nexport const B = () => <p>{eval}</p>;");
    expect(report.reasons).toEqual(["Line 1: it uses fetch.", "Line 2: it uses eval."]);
  });
});
