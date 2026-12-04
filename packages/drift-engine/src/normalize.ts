/**
 * Structural fingerprints for JSX, used by the copied-core-component rule.
 * An element becomes a token list: its role (explicit or implied by the
 * tag), its children (text and expressions collapse to "content") and a
 * closing "/". Attributes are ignored, so restyled copies still match.
 */
import { isHostTag, isNode, jsxAttributes, jsxName, staticString, walk, type Node } from "./ast.ts";

const INPUT_ROLES: Readonly<Record<string, string>> = {
  checkbox: "checkbox",
  radio: "radio",
  range: "slider",
  number: "spinbutton",
  button: "button",
  submit: "button",
  reset: "button",
  image: "button",
  search: "searchbox",
};

const TAG_ROLES: Readonly<Record<string, string>> = {
  button: "button",
  select: "combobox",
  option: "option",
  textarea: "textbox",
  dialog: "dialog",
  a: "link",
  fieldset: "group",
  form: "form",
  nav: "navigation",
  main: "main",
  header: "banner",
  footer: "contentinfo",
  aside: "complementary",
  section: "region",
  ul: "list",
  ol: "list",
  li: "listitem",
  table: "table",
  tr: "row",
  td: "cell",
  th: "columnheader",
  h1: "heading",
  h2: "heading",
  h3: "heading",
  h4: "heading",
  h5: "heading",
  h6: "heading",
  p: "paragraph",
  label: "label",
  legend: "legend",
  img: "img",
  svg: "graphics",
};

/** Roles a person operates. Copies of these are what the rule looks for. */
export const INTERACTIVE_ROLES: ReadonlySet<string> = new Set([
  "button",
  "textbox",
  "searchbox",
  "combobox",
  "checkbox",
  "radio",
  "switch",
  "slider",
  "spinbutton",
  "listbox",
  "option",
  "menu",
  "menuitem",
  "tab",
  "tablist",
  "dialog",
  "alertdialog",
]);

/** The role of a host element: an explicit role attribute, else the role its tag implies. */
export const elementRole = (opening: Node): string => {
  const name = jsxName(opening["name"]);
  const attrs = jsxAttributes(opening);
  const explicit = staticString(attrs.find((a) => a.name === "role")?.value ?? null);
  if (explicit) return explicit.trim().split(/\s+/)[0] ?? "generic";
  if (name === "input") {
    const type = staticString(attrs.find((a) => a.name === "type")?.value ?? null) ?? "text";
    return INPUT_ROLES[type.toLowerCase()] ?? "textbox";
  }
  return TAG_ROLES[name] ?? "generic";
};

const pushContent = (tokens: string[]): void => {
  if (tokens[tokens.length - 1] !== "content") tokens.push("content");
};

const childTokens = (children: unknown[], tokens: string[]): void => {
  for (const child of children) {
    if (!isNode(child)) continue;
    if (child.type === "JSXText") {
      if (String(child["value"]).trim().length > 0) pushContent(tokens);
    } else if (child.type === "JSXExpressionContainer") {
      if (isNode(child["expression"]) && child["expression"].type !== "JSXEmptyExpression") pushContent(tokens);
    } else if (child.type === "JSXElement") {
      elementTokens(child, tokens);
    } else if (child.type === "JSXFragment") {
      childTokens((child["children"] as unknown[]) ?? [], tokens);
    } else if (child.type === "JSXSpreadChild") {
      pushContent(tokens);
    }
  }
};

export const elementTokens = (element: Node, tokens: string[] = []): string[] => {
  const opening = element["openingElement"] as Node;
  const name = jsxName(opening["name"]);
  tokens.push(isHostTag(name) ? elementRole(opening) : `C:${name}`);
  childTokens((element["children"] as unknown[]) ?? [], tokens);
  tokens.push("/");
  return tokens;
};

export const SHINGLE_SIZE = 3;

export const shingles = (tokens: readonly string[]): Set<string> => {
  if (tokens.length < SHINGLE_SIZE) return new Set([tokens.join(" ")]);
  const out = new Set<string>();
  for (let i = 0; i + SHINGLE_SIZE <= tokens.length; i += 1) out.add(tokens.slice(i, i + SHINGLE_SIZE).join(" "));
  return out;
};

/** Jaccard similarity of the two token lists' shingle sets, from 0 to 1. */
export const similarity = (a: readonly string[], b: readonly string[]): number => {
  if (a.join(" ") === b.join(" ")) return 1;
  const sa = shingles(a);
  const sb = shingles(b);
  let shared = 0;
  for (const s of sa) if (sb.has(s)) shared += 1;
  const union = sa.size + sb.size - shared;
  return union === 0 ? 0 : shared / union;
};

export interface ComponentScope {
  name: string;
  line: number;
  body: Node;
}

const isComponentName = (name: unknown): name is string => typeof name === "string" && /^[A-Z]/.test(name);

/** Function components declared in a file: function declarations and arrow or function expressions bound to a capitalised name. */
export const componentScopes = (ast: Node): ComponentScope[] => {
  const scopes: ComponentScope[] = [];
  walk(ast, (node) => {
    if (node.type === "FunctionDeclaration") {
      const id = node["id"];
      const name = isNode(id) ? id["name"] : undefined;
      if (isComponentName(name)) {
        scopes.push({ name, line: node.loc?.start.line ?? 1, body: node });
        return false;
      }
    }
    if (node.type === "VariableDeclarator") {
      const id = node["id"];
      const init = node["init"];
      const name = isNode(id) ? id["name"] : undefined;
      if (isComponentName(name) && isNode(init) && (init.type === "ArrowFunctionExpression" || init.type === "FunctionExpression")) {
        scopes.push({ name, line: node.loc?.start.line ?? 1, body: init });
        return false;
      }
    }
    return undefined;
  });
  return scopes;
};

export interface InteractiveElement {
  role: string;
  tokens: string[];
  element: Node;
}

/** Host elements with an interactive role inside a component, with their fingerprints. */
export const interactiveElements = (scope: Node): InteractiveElement[] => {
  const found: InteractiveElement[] = [];
  walk(scope, (node) => {
    if (node.type !== "JSXElement") return undefined;
    const opening = node["openingElement"] as Node;
    const name = jsxName(opening["name"]);
    if (!isHostTag(name)) return undefined;
    const role = elementRole(opening);
    if (INTERACTIVE_ROLES.has(role)) found.push({ role, tokens: elementTokens(node), element: node });
    return undefined;
  });
  return found;
};

export interface Signature {
  component: string;
  tokens: readonly string[];
}

/** Fingerprints of every interactive element in every component of a source file. */
export const extractSignatures = (ast: Node): Signature[] =>
  componentScopes(ast).flatMap((scope) =>
    interactiveElements(scope.body).map((el) => ({ component: scope.name, tokens: el.tokens })),
  );
