/**
 * Messages between the Workbench page and the sandbox frame. Both sides
 * check every message with these guards before acting on it.
 */

/** Render timeout: no result within this time destroys and recreates the frame. */
export const SANDBOX_TIMEOUT_MS = 5_000;
/** Property runs per check inside the sandbox. */
export const PROPERTY_RUNS = 50;

export interface AxeSummary {
  violations: { id: string; impact: string; help: string; nodes: number }[];
  passes: number;
  incomplete: number;
}

export interface PropertySummary {
  runs: number;
  /** Number of focusable elements the properties were checked on. */
  checked: number;
  failures: string[];
}

export type ParentMessage =
  | { type: "render"; runId: string; tsx: string; css: string }
  | { type: "capture"; runId: string };

export type ChildMessage =
  | { type: "ready" }
  | { type: "result"; runId: string; axe: AxeSummary | null; properties: PropertySummary | null; renderError: string | null }
  | { type: "capture"; runId: string; mime: "image/png" | "image/jpeg"; dataUrl: string; bytes: number }
  | { type: "capture"; runId: string; error: "too_large" | "failed" };

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const isString = (value: unknown): value is string => typeof value === "string";

export const isParentMessage = (value: unknown): value is ParentMessage => {
  if (!isRecord(value) || !isString(value["runId"])) return false;
  if (value["type"] === "render") return isString(value["tsx"]) && isString(value["css"]);
  // A capture request carries only its type and run id, so a capture reply is never mistaken for one.
  return value["type"] === "capture" && Object.keys(value).length === 2;
};

const isAxeSummary = (value: unknown): value is AxeSummary =>
  isRecord(value) &&
  Array.isArray(value["violations"]) &&
  value["violations"].every(
    (v) => isRecord(v) && isString(v["id"]) && isString(v["impact"]) && isString(v["help"]) && typeof v["nodes"] === "number",
  ) &&
  typeof value["passes"] === "number" &&
  typeof value["incomplete"] === "number";

const isPropertySummary = (value: unknown): value is PropertySummary =>
  isRecord(value) &&
  typeof value["runs"] === "number" &&
  typeof value["checked"] === "number" &&
  Array.isArray(value["failures"]) &&
  value["failures"].every(isString);

export const isChildMessage = (value: unknown): value is ChildMessage => {
  if (!isRecord(value)) return false;
  if (value["type"] === "ready") return true;
  if (!isString(value["runId"])) return false;
  if (value["type"] === "result") {
    return (
      (value["axe"] === null || isAxeSummary(value["axe"])) &&
      (value["properties"] === null || isPropertySummary(value["properties"])) &&
      (value["renderError"] === null || isString(value["renderError"]))
    );
  }
  if (value["type"] === "capture") {
    if ("error" in value) return value["error"] === "too_large" || value["error"] === "failed";
    return (
      (value["mime"] === "image/png" || value["mime"] === "image/jpeg") &&
      isString(value["dataUrl"]) &&
      typeof value["bytes"] === "number"
    );
  }
  return false;
};
