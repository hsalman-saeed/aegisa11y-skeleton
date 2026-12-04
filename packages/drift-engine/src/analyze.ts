/**
 * Deterministic accessibility drift checks. Pure: no file system, no
 * clock, no network. The command line, the Kiro hooks and the browser
 * Workbench all call `analyze` with the same inputs and get the same report.
 */
import type { RuleSlug } from "../fixtures/rule-slugs.ts";
import {
  ParseFailure,
  columnOf,
  isHostTag,
  isNode,
  jsxAttributes,
  jsxName,
  lineOf,
  parseTsx,
  staticExpressionString,
  staticString,
  walk,
  type Node,
} from "./ast.ts";
import { COPY_SIMILARITY_THRESHOLD, CORE_SIGNATURES, LABELLED_CORE_FIELDS } from "./core-signatures.ts";
import { checkCss, findColourLiteral, isRemovedOutline } from "./css-checks.ts";
import { componentScopes, elementRole, interactiveElements, similarity } from "./normalize.ts";

export const ENGINE_VERSION = "0.1.0";

export type Severity = "blocking" | "advisory";

export interface SourceInput {
  /** Repository-relative path with forward slashes, or "snippet" for pasted code. */
  path: string;
  code: string;
  /** The application folder name when the file belongs to apps/, otherwise undefined. */
  app?: string | undefined;
}

export interface Finding {
  rule: RuleSlug;
  severity: Severity;
  app: string | null;
  path: string;
  line: number;
  column: number;
  message: string;
  wcag?: string;
  guidanceKey: string;
}

export interface DriftReport {
  engineVersion: string;
  generatedAt: string;
  scanned: number;
  findings: Finding[];
}

export interface AllowlistEntry {
  rule: RuleSlug;
  path: string;
  line: number;
  reason: string;
}

export interface AnalyzeOptions {
  /** ISO time stamp for the report. Callers pass it so the engine never reads the clock. */
  generatedAt: string;
  allowlist?: readonly AllowlistEntry[] | undefined;
  similarityThreshold?: number | undefined;
}

interface RuleMeta {
  severity: Severity;
  wcag?: string;
  guidanceKey: string;
}

export const RULE_META: Readonly<Record<RuleSlug, RuleMeta>> = {
  "raw-form-control": { severity: "blocking", wcag: "1.3.1, 3.3.2, 4.1.2", guidanceKey: "use-core-component" },
  "copied-core-component": { severity: "blocking", wcag: "4.1.2", guidanceKey: "extend-core-component" },
  "color-literal": { severity: "blocking", wcag: "1.4.3, 1.4.11", guidanceKey: "use-theme-token" },
  "inline-focus-override": { severity: "blocking", wcag: "2.4.7", guidanceKey: "keep-focus-ring" },
  "core-deep-import": { severity: "blocking", guidanceKey: "import-public-entry" },
  "missing-label-prop": { severity: "blocking", wcag: "1.3.1, 3.3.2", guidanceKey: "add-visible-label" },
  "missing-page-title": { severity: "advisory", wcag: "2.4.2", guidanceKey: "set-page-title" },
  "portal-model-call": { severity: "blocking", guidanceKey: "remove-network-call" },
  "parse-error": { severity: "blocking", guidanceKey: "fix-syntax" },
};

const RAW_CONTROL_TAGS = new Set(["input", "select", "textarea", "button", "dialog"]);
const DIALOG_ROLES = new Set(["dialog", "alertdialog"]);
const NETWORK_CONSTRUCTORS = new Set(["XMLHttpRequest", "WebSocket", "EventSource"]);
const HTTP_CLIENT_PACKAGES = [
  "axios",
  "ky",
  "got",
  "node-fetch",
  "cross-fetch",
  "isomorphic-fetch",
  "superagent",
  "undici",
  "openai",
  "@anthropic-ai/",
  "@aws-sdk/",
  "@google/generative-ai",
  "@google/genai",
  "ai",
  "@ai-sdk/",
  "cohere-ai",
  "@mistralai/",
];
const CORE_PACKAGE = "@aegis/a11y-core";
const OUTLINE_KEYS = new Map([
  ["outline", "outline"],
  ["outlineStyle", "outline-style"],
  ["outlineWidth", "outline-width"],
  ["outlineColor", "outline-color"],
]);

type Collector = (rule: RuleSlug, line: number, column: number, message: string) => void;

const isHttpClient = (source: string): boolean =>
  HTTP_CLIENT_PACKAGES.some((p) => (p.endsWith("/") ? source.startsWith(p) : source === p || source.startsWith(`${p}/`)));

/** Resolves a relative import against the importing file, in posix form. */
const resolveRelative = (fromPath: string, source: string): string => {
  const parts = fromPath.split("/").slice(0, -1);
  for (const segment of source.split("/")) {
    if (segment === "..") parts.pop();
    else if (segment !== "." && segment !== "") parts.push(segment);
  }
  return parts.join("/");
};

const checkImportSource = (input: SourceInput, source: string, node: Node, add: Collector): void => {
  if (source.startsWith(`${CORE_PACKAGE}/`)) {
    add("core-deep-import", lineOf(node), columnOf(node), `Import "${source}" reaches into the foundation's internal files. Import from "${CORE_PACKAGE}" instead.`);
  } else if (source.startsWith(".")) {
    const resolved = input.path === "snippet" ? source : resolveRelative(input.path, source);
    if (/(^|\/)packages\//.test(resolved)) {
      add("core-deep-import", lineOf(node), columnOf(node), `Relative import "${source}" reaches into packages/. Import from "${CORE_PACKAGE}" instead.`);
    }
  }
  if (input.app !== undefined && isHttpClient(source)) {
    add("portal-model-call", lineOf(node), columnOf(node), `Portals must not import a network or AI client ("${source}").`);
  }
};

/** Style object checks shared by JSX style props: colour literals and removed outlines. */
const checkStyleObject = (object: Node, add: Collector): void => {
  const properties = (object["properties"] as unknown[]) ?? [];
  for (const property of properties) {
    if (!isNode(property) || property.type !== "ObjectProperty") continue;
    const keyNode = property["key"];
    const key = isNode(keyNode) ? String(keyNode["name"] ?? keyNode["value"] ?? "") : "";
    const value = property["value"];
    if (!isNode(value)) continue;
    if (value.type === "ObjectExpression") {
      checkStyleObject(value, add);
      continue;
    }
    const text = staticExpressionString(value) ?? (value.type === "NumericLiteral" ? String(value["value"]) : null);
    if (text === null) continue;
    const colour = findColourLiteral(text);
    if (colour && !OUTLINE_KEYS.has(key)) {
      add("color-literal", lineOf(value), columnOf(value), `Colour literal "${colour}" in a style prop. Use a theme token (CSS custom property) instead.`);
    }
    const cssName = OUTLINE_KEYS.get(key);
    if (cssName && isRemovedOutline(cssName, text)) {
      add("inline-focus-override", lineOf(value), columnOf(value), `Inline style "${key}: ${text}" removes the visible focus ring.`);
    }
  }
};

const isPagePath = (path: string): boolean => /\/pages\//.test(path);
const isTitledShell = (name: string): boolean => name === "PageShell" || /Layout$/.test(name);

const analyzeScript = (input: SourceInput, add: Collector, threshold: number): void => {
  let ast: Node;
  try {
    ast = parseTsx(input.code);
  } catch (error) {
    const failure = error instanceof ParseFailure ? error : new ParseFailure(String(error), 1, 0);
    add("parse-error", failure.line, failure.column + 1, `This file could not be parsed: ${failure.message}.`);
    return;
  }

  const inApp = input.app !== undefined;
  let shells = 0;

  walk(ast, (node, ctx) => {
    switch (node.type) {
      case "ImportDeclaration":
      case "ExportNamedDeclaration":
      case "ExportAllDeclaration": {
        const source = node["source"];
        if (isNode(source) && source.type === "StringLiteral") checkImportSource(input, String(source["value"]), node, add);
        break;
      }
      case "ImportExpression": {
        const source = node["source"];
        if (isNode(source)) {
          const text = staticExpressionString(source);
          if (text !== null) checkImportSource(input, text, node, add);
        }
        break;
      }
      case "CallExpression": {
        const callee = node["callee"];
        if (!isNode(callee)) break;
        if (callee.type === "Import") {
          const arg = (node["arguments"] as unknown[])[0];
          const text = isNode(arg) ? staticExpressionString(arg) : null;
          if (text !== null) checkImportSource(input, text, node, add);
        }
        if (!inApp) break;
        if (callee.type === "Identifier" && callee["name"] === "fetch") {
          add("portal-model-call", lineOf(node), columnOf(node), "Portals must not make network requests (fetch).");
        } else if (callee.type === "MemberExpression") {
          const object = callee["object"];
          const property = callee["property"];
          const prop = isNode(property) ? property["name"] : undefined;
          const obj = isNode(object) ? object["name"] : undefined;
          if (prop === "fetch" || (obj === "navigator" && prop === "sendBeacon")) {
            add("portal-model-call", lineOf(node), columnOf(node), `Portals must not make network requests (${String(obj ?? "")}.${String(prop)}).`);
          }
        } else if (callee.type === "Identifier" && callee["name"] === "require") {
          const arg = (node["arguments"] as unknown[])[0];
          const text = isNode(arg) ? staticExpressionString(arg) : null;
          if (text !== null) checkImportSource(input, text, node, add);
        }
        break;
      }
      case "NewExpression": {
        const callee = node["callee"];
        if (inApp && isNode(callee) && callee.type === "Identifier" && NETWORK_CONSTRUCTORS.has(String(callee["name"]))) {
          add("portal-model-call", lineOf(node), columnOf(node), `Portals must not open network connections (${String(callee["name"])}).`);
        }
        break;
      }
      case "JSXOpeningElement": {
        const name = jsxName(node["name"]);
        const attrs = jsxAttributes(node);
        if (isHostTag(name)) {
          const role = staticString(attrs.find((a) => a.name === "role")?.value ?? null);
          if (RAW_CONTROL_TAGS.has(name)) {
            add("raw-form-control", lineOf(node), columnOf(node), `Raw <${name}> bypasses the shared components. Use the matching component from "${CORE_PACKAGE}".`);
          } else if (role !== null && DIALOG_ROLES.has(role)) {
            add("raw-form-control", lineOf(node), columnOf(node), `Hand-made dialog markup (role="${role}"). Use ConfirmDialog from "${CORE_PACKAGE}".`);
          }
        } else {
          const base = name.split(".").pop() ?? name;
          if (LABELLED_CORE_FIELDS.has(base)) {
            const label = attrs.find((a) => a.name === "label");
            const text = label ? staticString(label.value) : "";
            if (!label || (text !== null && text.trim().length === 0)) {
              add("missing-label-prop", lineOf(node), columnOf(node), `<${name}> needs a non-empty visible label prop.`);
            }
          }
          if (inApp && isTitledShell(base)) {
            shells += 1;
            const title = attrs.find((a) => a.name === "title");
            const text = title ? staticString(title.value) : "";
            if (!title || (text !== null && text.trim().length === 0)) {
              add("missing-page-title", lineOf(node), columnOf(node), `<${name}> is rendered without a page title.`);
            }
          }
        }
        for (const attr of attrs) {
          if (attr.name === "style" && attr.value?.type === "JSXExpressionContainer") {
            const expression = attr.value["expression"];
            if (isNode(expression) && expression.type === "ObjectExpression") checkStyleObject(expression, add);
          }
          if (attr.name === "className" || attr.name === "class") {
            const text = staticString(attr.value);
            if (text !== null && /(^|\s|:)outline-(none|0)(\s|$)/.test(text)) {
              add("inline-focus-override", lineOf(attr.node), columnOf(attr.node), `Class "${text}" removes the visible focus ring.`);
            }
          }
        }
        void ctx;
        break;
      }
      default:
        break;
    }
    return undefined;
  });

  if (inApp && isPagePath(input.path) && shells === 0) {
    add("missing-page-title", 1, 1, "This page file does not render a page shell or layout with a title.");
  }

  // Copied core components: hand-made interactive elements that match a core fingerprint.
  for (const scope of componentScopes(ast)) {
    const reportedRoles = new Set<string>();
    for (const el of interactiveElements(scope.body)) {
      const opening = el.element["openingElement"] as Node;
      const tag = jsxName(opening["name"]);
      const role = elementRole(opening);
      if (RAW_CONTROL_TAGS.has(tag) || DIALOG_ROLES.has(role)) continue; // already a raw-form-control finding
      if (reportedRoles.has(el.role)) continue;
      const matches = [
        ...new Set(CORE_SIGNATURES.filter((s) => similarity(el.tokens, s.tokens) >= threshold).map((s) => s.component)),
      ].sort();
      if (matches.length === 0) continue;
      reportedRoles.add(el.role);
      const names = matches.length === 1 ? matches[0] : `${matches.slice(0, -1).join(", ")} or ${matches.at(-1)}`;
      add(
        "copied-core-component",
        scope.line,
        1,
        `${scope.name} re-creates a shared component (role "${el.role}"). Use or extend ${names} from "${CORE_PACKAGE}" instead.`,
      );
    }
  }
};

const compareFindings = (a: Finding, b: Finding): number =>
  a.path < b.path ? -1 : a.path > b.path ? 1 : a.line - b.line || a.column - b.column || (a.rule < b.rule ? -1 : a.rule > b.rule ? 1 : 0) || (a.message < b.message ? -1 : a.message > b.message ? 1 : 0);

export const isStylesheet = (path: string): boolean => path.toLowerCase().endsWith(".css");

/** Runs every rule over the inputs. Output is sorted and identical for identical inputs. */
export const analyze = (inputs: readonly SourceInput[], options: AnalyzeOptions): DriftReport => {
  const threshold = options.similarityThreshold ?? COPY_SIMILARITY_THRESHOLD;
  const allow = options.allowlist ?? [];
  const findings: Finding[] = [];
  const sorted = [...inputs].sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));

  for (const input of sorted) {
    const seen = new Set<string>();
    const add: Collector = (rule, line, column, message) => {
      const key = `${rule}:${line}:${column}:${message}`;
      if (seen.has(key)) return;
      seen.add(key);
      if (allow.some((e) => e.rule === rule && e.path === input.path && e.line === line)) return;
      const meta = RULE_META[rule];
      const finding: Finding = {
        rule,
        severity: meta.severity,
        app: input.app ?? null,
        path: input.path,
        line,
        column,
        message,
        guidanceKey: meta.guidanceKey,
      };
      if (meta.wcag !== undefined) finding.wcag = meta.wcag;
      findings.push(finding);
    };

    if (isStylesheet(input.path)) {
      for (const hit of checkCss(input.code)) {
        add(
          hit.rule,
          hit.line,
          hit.column,
          hit.rule === "color-literal"
            ? `Colour literal "${hit.detail}" in a stylesheet. Use a theme token (CSS custom property) instead.`
            : `"${hit.detail}" removes the visible focus ring.`,
        );
      }
    } else {
      analyzeScript(input, add, threshold);
    }
  }

  findings.sort(compareFindings);
  return { engineVersion: ENGINE_VERSION, generatedAt: options.generatedAt, scanned: sorted.length, findings };
};

export const hasBlocking = (report: DriftReport): boolean => report.findings.some((f) => f.severity === "blocking");
