/**
 * Audit log of decisions on AI drafts, kept only in this browser under
 * the Workbench storage prefix. One event per decision.
 */
import { STORAGE_KEYS, type DraftStorage } from "@aegis/a11y-core";
import type { CheckResult } from "../checks/checks";
import type { Disposition, RunKind } from "./stepper";

export interface AuditEvent {
  eventTime: string;
  disposition: Disposition;
  checkResult: CheckResult | "NOT_RUN";
  rule: string;
  patchSha256: string;
  edited: boolean;
  runKind: RunKind;
}

const DISPOSITIONS = new Set(["ACCEPT", "MODIFY", "REJECT"]);
const CHECK_RESULTS = new Set(["CHECKS_PASSED", "CHECKS_FAILED", "CHECKS_INCOMPLETE", "NOT_RUN"]);
const RUN_KINDS = new Set(["live", "simulated", "recorded", "agent"]);

export const isAuditEvent = (value: unknown): value is AuditEvent => {
  if (typeof value !== "object" || value === null) return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v["eventTime"] === "string" &&
    DISPOSITIONS.has(String(v["disposition"])) &&
    CHECK_RESULTS.has(String(v["checkResult"])) &&
    typeof v["rule"] === "string" &&
    typeof v["patchSha256"] === "string" &&
    /^[0-9a-f]{64}$/.test(v["patchSha256"]) &&
    typeof v["edited"] === "boolean" &&
    RUN_KINDS.has(String(v["runKind"]))
  );
};

const isAuditLog = (value: unknown): value is AuditEvent[] => Array.isArray(value) && value.every(isAuditEvent);

export const readAudit = (storage: DraftStorage): AuditEvent[] => {
  const result = storage.read<AuditEvent[]>(STORAGE_KEYS.workbenchAudit, isAuditLog);
  return result.status === "ok" ? result.data : [];
};

export const appendAudit = (storage: DraftStorage, event: AuditEvent): AuditEvent[] => {
  const next = [...readAudit(storage), event];
  storage.write(STORAGE_KEYS.workbenchAudit, next);
  return next;
};

export const auditJson = (events: readonly AuditEvent[]): string => `${JSON.stringify(events, null, 2)}\n`;

export const sha256Hex = async (text: string): Promise<string> => {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
};
