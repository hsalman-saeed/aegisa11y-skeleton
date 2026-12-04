/**
 * Minimal AST helpers over @babel/parser output. The engine only needs a
 * generic node shape, so it does not depend on the full Babel type set.
 */
import { parse } from "@babel/parser";

export interface Position {
  line: number;
  /** 0-based, as Babel reports it. */
  column: number;
}

export interface Node {
  type: string;
  loc?: { start: Position; end: Position } | null;
  [key: string]: unknown;
}

export class ParseFailure extends Error {
  readonly line: number;
  readonly column: number;
  constructor(message: string, line: number, column: number) {
    super(message);
    this.name = "ParseFailure";
    this.line = line;
    this.column = column;
  }
}

/** Parses TypeScript with JSX. Throws ParseFailure with a 1-based line on bad input. */
export const parseTsx = (code: string): Node => {
  try {
    return parse(code, {
      sourceType: "module",
      plugins: ["typescript", "jsx"],
      errorRecovery: false,
    }) as unknown as Node;
  } catch (error) {
    const loc = (error as { loc?: { line?: number; column?: number } }).loc;
    const reason = error instanceof Error ? error.message.replace(/\s*\(\d+:\d+\)\s*$/, "") : "Unknown parse error";
    throw new ParseFailure(reason, loc?.line ?? 1, loc?.column ?? 0);
  }
};

const SKIP_KEYS = new Set([
  "loc",
  "start",
  "end",
  "range",
  "extra",
  "comments",
  "leadingComments",
  "trailingComments",
  "innerComments",
  "tokens",
]);

export const isNode = (value: unknown): value is Node =>
  typeof value === "object" && value !== null && typeof (value as { type?: unknown }).type === "string";

export interface VisitContext {
  parent: Node | null;
  key: string | null;
  ancestors: readonly Node[];
}

/** Depth-first walk in source order. Return false from the visitor to skip a subtree. */
export const walk = (root: Node, visit: (node: Node, ctx: VisitContext) => boolean | void): void => {
  const stack: Node[] = [];
  const step = (node: Node, parent: Node | null, key: string | null): void => {
    if (visit(node, { parent, key, ancestors: stack }) === false) return;
    stack.push(node);
    for (const childKey of Object.keys(node)) {
      if (SKIP_KEYS.has(childKey)) continue;
      const value = node[childKey];
      if (Array.isArray(value)) {
        for (const item of value) if (isNode(item)) step(item, node, childKey);
      } else if (isNode(value)) {
        step(value, node, childKey);
      }
    }
    stack.pop();
  };
  step(root, null, null);
};

export const lineOf = (node: Node): number => node.loc?.start.line ?? 1;
export const columnOf = (node: Node): number => (node.loc?.start.column ?? 0) + 1;

/** The tag name of a JSX element: "input", "Button" or "Dialog.Content". */
export const jsxName = (nameNode: unknown): string => {
  if (!isNode(nameNode)) return "";
  if (nameNode.type === "JSXIdentifier") return String(nameNode["name"]);
  if (nameNode.type === "JSXMemberExpression") return `${jsxName(nameNode["object"])}.${jsxName(nameNode["property"])}`;
  if (nameNode.type === "JSXNamespacedName") return `${jsxName(nameNode["namespace"])}:${jsxName(nameNode["name"])}`;
  return "";
};

export const isHostTag = (name: string): boolean => /^[a-z]/.test(name);

export interface JsxAttribute {
  name: string;
  node: Node;
  /** The attribute value node: a StringLiteral, JSXExpressionContainer or null for boolean attributes. */
  value: Node | null;
}

export const jsxAttributes = (opening: Node): JsxAttribute[] => {
  const attrs = (opening["attributes"] as unknown[] | undefined) ?? [];
  const out: JsxAttribute[] = [];
  for (const attr of attrs) {
    if (!isNode(attr) || attr.type !== "JSXAttribute") continue;
    const value = attr["value"];
    out.push({ name: jsxName(attr["name"]), node: attr, value: isNode(value) ? value : null });
  }
  return out;
};

/** The static string an attribute value holds, or null when it is computed. */
export const staticString = (value: Node | null): string | null => {
  if (value === null) return null;
  if (value.type === "StringLiteral") return String(value["value"]);
  if (value.type === "JSXExpressionContainer") {
    const expression = value["expression"];
    if (isNode(expression)) return staticExpressionString(expression);
  }
  return null;
};

export const staticExpressionString = (expression: Node): string | null => {
  if (expression.type === "StringLiteral") return String(expression["value"]);
  if (expression.type === "TemplateLiteral") {
    const expressions = expression["expressions"] as unknown[];
    const quasis = expression["quasis"] as Node[];
    if (expressions.length === 0 && quasis.length === 1) {
      const cooked = (quasis[0]?.["value"] as { cooked?: string } | undefined)?.cooked;
      return cooked ?? null;
    }
  }
  return null;
};
