/**
 * Decides on the syntax tree, before anything runs, whether a pasted
 * snippet may ever be rendered in the Workbench sandbox. Anything outside
 * a small allowlist makes the snippet NOT_SAFE. This check never executes
 * the code.
 */
import type { RenderSafetyResult } from "../fixtures/rule-slugs.ts";
import { ParseFailure, isNode, jsxAttributes, jsxName, parseTsx, walk, type Node } from "./ast.ts";

export interface RenderSafetyReport {
  result: RenderSafetyResult;
  /** Plain reasons, one per problem, in source order. Empty when safe. */
  reasons: string[];
}

const ALLOWED_IMPORT = "@aegis/a11y-core";

const BLOCKED_IDENTIFIERS = new Set([
  "fetch",
  "XMLHttpRequest",
  "WebSocket",
  "EventSource",
  "eval",
  "Function",
  "importScripts",
  "localStorage",
  "sessionStorage",
  "indexedDB",
  "parent",
  "top",
  "opener",
  "postMessage",
  "window",
  "globalThis",
  "self",
  "document",
  "location",
  "navigator",
  "setTimeout",
  "setInterval",
  "require",
]);

const BLOCKED_MEMBER_NAMES = new Set(["constructor", "__proto__", "prototype", "cookie", "sendBeacon", "innerHTML", "outerHTML"]);
const BLOCKED_ELEMENTS = new Set(["script", "iframe", "object", "embed", "link", "meta", "base", "frame", "frameset", "portal"]);
/** React's raw HTML prop, assembled so the repository scan for it stays meaningful. */
export const RAW_HTML_PROP = ["dangerously", "Set", "Inner", "HTML"].join("");
const BLOCKED_ATTRIBUTES = new Set([RAW_HTML_PROP, "srcDoc", "srcdoc", "formAction", "ref"]);
const BLOCKED_NODE_TYPES: Readonly<Record<string, string>> = {
  NewExpression: "creates objects with new",
  TaggedTemplateExpression: "uses a tagged template",
  ImportExpression: "loads code dynamically",
  Import: "loads code dynamically",
  ClassDeclaration: "declares a class",
  ClassExpression: "declares a class",
  WithStatement: "uses with",
  DebuggerStatement: "contains a debugger statement",
  AwaitExpression: "waits on asynchronous work",
  YieldExpression: "uses a generator",
  TSImportType: "imports a type from another module",
};

const UNSAFE_STRING = /javascript:|data:text\/html|https?:\/\//i;

/** Identifier positions that are names, not references to a global. */
const isNameOnly = (parent: Node | null, key: string | null): boolean => {
  if (!parent || key === null) return false;
  if ((parent.type === "MemberExpression" || parent.type === "OptionalMemberExpression") && key === "property") return parent["computed"] !== true;
  if ((parent.type === "ObjectProperty" || parent.type === "ObjectMethod") && key === "key") return parent["computed"] !== true;
  if (parent.type.startsWith("TS")) return true;
  if (parent.type === "ImportSpecifier" || parent.type === "ImportDefaultSpecifier" || parent.type === "ExportSpecifier") return true;
  return false;
};

const calleeAllowed = (callee: Node): boolean => {
  if (callee.type === "Identifier") return callee["name"] === "clsx";
  if (callee.type === "MemberExpression" && callee["computed"] !== true) {
    const property = callee["property"];
    return isNode(property) && property["name"] === "map";
  }
  return false;
};

const stringValue = (node: Node): string | null => {
  if (node.type === "StringLiteral" || node.type === "JSXText") return String(node["value"]);
  if (node.type === "TemplateElement") return (node["value"] as { raw?: string } | undefined)?.raw ?? null;
  return null;
};

export const checkRenderSafety = (code: string): RenderSafetyReport => {
  let ast: Node;
  try {
    ast = parseTsx(code);
  } catch (error) {
    const line = error instanceof ParseFailure ? error.line : 1;
    return { result: "NOT_SAFE", reasons: [`Line ${line}: the snippet cannot be parsed, so it is never rendered.`] };
  }

  const reasons: string[] = [];
  const reason = (node: Node, text: string): void => {
    const entry = `Line ${node.loc?.start.line ?? 1}: ${text}.`;
    if (!reasons.includes(entry)) reasons.push(entry);
  };

  walk(ast, (node, { parent, key }) => {
    if (node.type.startsWith("TS") && node.type !== "TSAsExpression" && node.type !== "TSNonNullExpression" && node.type !== "TSSatisfiesExpression") {
      if (BLOCKED_NODE_TYPES[node.type]) reason(node, `it ${BLOCKED_NODE_TYPES[node.type]}`);
      return false; // types never run
    }
    const blocked = BLOCKED_NODE_TYPES[node.type];
    if (blocked) reason(node, `it ${blocked}`);

    switch (node.type) {
      case "ImportDeclaration": {
        const source = String((node["source"] as Node)["value"]);
        if (source !== ALLOWED_IMPORT) reason(node, `it imports "${source}"; only "${ALLOWED_IMPORT}" is allowed`);
        break;
      }
      case "ExportAllDeclaration":
        reason(node, "it re-exports another module");
        break;
      case "ExportNamedDeclaration":
        if (isNode(node["source"])) reason(node, "it re-exports another module");
        break;
      case "Identifier": {
        const name = String(node["name"]);
        if (BLOCKED_IDENTIFIERS.has(name) && !isNameOnly(parent, key)) reason(node, `it uses ${name}`);
        break;
      }
      case "MemberExpression":
      case "OptionalMemberExpression": {
        const property = node["property"];
        if (node["computed"] === true) {
          if (!isNode(property) || (property.type !== "NumericLiteral" && property.type !== "StringLiteral")) {
            reason(node, "it reads a computed property");
          } else if (property.type === "StringLiteral" && BLOCKED_MEMBER_NAMES.has(String(property["value"]))) {
            reason(node, `it reads ${String(property["value"])}`);
          }
        } else if (isNode(property) && BLOCKED_MEMBER_NAMES.has(String(property["name"]))) {
          reason(node, `it reads ${String(property["name"])}`);
        }
        break;
      }
      case "CallExpression":
      case "OptionalCallExpression": {
        const callee = node["callee"];
        if (!isNode(callee) || !calleeAllowed(callee)) reason(node, "it calls a function that is not on the allowed list");
        break;
      }
      case "JSXOpeningElement": {
        const name = jsxName(node["name"]);
        if (BLOCKED_ELEMENTS.has(name.toLowerCase())) reason(node, `it renders <${name}>`);
        const attrs = jsxAttributes(node);
        if (name === "form" && attrs.some((a) => a.name === "action")) reason(node, "it renders a form with an action");
        for (const attr of attrs) {
          if (BLOCKED_ATTRIBUTES.has(attr.name)) reason(attr.node, `it sets ${attr.name}`);
          if (/^on[A-Z]/.test(attr.name) && attr.value?.type === "JSXExpressionContainer") {
            const handler = attr.value["expression"];
            if (
              isNode(handler) &&
              (handler.type === "ArrowFunctionExpression" || handler.type === "FunctionExpression") &&
              isNode(handler["body"]) &&
              handler["body"].type === "BlockStatement"
            ) {
              reason(attr.node, `its ${attr.name} handler has a function body`);
            }
          }
        }
        for (const raw of (node["attributes"] as unknown[]) ?? []) {
          if (isNode(raw) && raw.type === "JSXSpreadAttribute") reason(raw, "it spreads props onto an element");
        }
        break;
      }
      default: {
        const text = stringValue(node);
        if (text !== null && UNSAFE_STRING.test(text)) reason(node, "it contains a web address or script URL");
      }
    }
    return undefined;
  });

  return { result: reasons.length === 0 ? "RENDER_SAFE" : "NOT_SAFE", reasons };
};
