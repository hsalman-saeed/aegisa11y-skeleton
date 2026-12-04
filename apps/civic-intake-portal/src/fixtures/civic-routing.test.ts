import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { ID_PATTERN } from "@aegis/a11y-core";
import {
  CATEGORIES,
  DEPARTMENTS,
  GENERAL_SERVICES_ID,
  NEIGHBOURHOODS,
  SEEDED_REPORTS,
  SEVERITIES,
} from "./civic-fixtures";
import { routeReport } from "./civic-routing";

const severityIds = SEVERITIES.map((s) => s.id);
const categoryIds = CATEGORIES.map((c) => c.id);

describe("civic routing and fixtures", () => {
  it("every category points at a department that exists", () => {
    const departmentIds = new Set(DEPARTMENTS.map((d) => d.id));
    for (const category of CATEGORIES) {
      expect(departmentIds.has(category.departmentId)).toBe(true);
    }
  });

  it("property: routing is total and deterministic for known categories", () => {
    fc.assert(
      fc.property(fc.constantFrom(...categoryIds), fc.constantFrom(...severityIds), (categoryId, severity) => {
        const first = routeReport(categoryId, severity);
        const second = routeReport(categoryId, severity);
        expect(first).toEqual(second);
        const expected = CATEGORIES.find((c) => c.id === categoryId)?.departmentId;
        expect(first.departmentId).toBe(expected);
      }),
      { numRuns: 100 },
    );
  });

  it("property: unknown categories fall back to General Services", () => {
    fc.assert(
      fc.property(
        fc.string().filter((s) => !categoryIds.includes(s)),
        fc.constantFrom(...severityIds),
        (unknown, severity) => {
          expect(routeReport(unknown, severity).departmentId).toBe(GENERAL_SERVICES_ID);
        },
      ),
      { numRuns: 100 },
    );
  });

  it("only urgent hazard shows the emergency notice", () => {
    for (const severity of SEVERITIES) {
      const result = routeReport("pothole", severity.id);
      expect(result.showsEmergencyNotice).toBe(severity.id === "urgent-hazard");
      expect(result.priorityLabel).toBe(severity.priorityLabel);
    }
  });

  it("seeded reports use valid, unique demo ids and known references", () => {
    const ids = SEEDED_REPORTS.map((r) => r.trackingId);
    expect(new Set(ids).size).toBe(ids.length);
    const neighbourhoodIds = new Set(NEIGHBOURHOODS.map((n) => n.id));
    for (const report of SEEDED_REPORTS) {
      expect(report.trackingId).toMatch(ID_PATTERN);
      expect(report.trackingId.startsWith("DEMO-CIV-")).toBe(true);
      expect(categoryIds).toContain(report.categoryId);
      expect(neighbourhoodIds.has(report.neighbourhoodId)).toBe(true);
      expect(Number.isNaN(Date.parse(report.lastUpdate))).toBe(false);
    }
  });

  it("seeded reports cover every board status", () => {
    const statuses = new Set(SEEDED_REPORTS.map((r) => r.status));
    expect([...statuses].sort()).toEqual(["In progress", "Received", "Resolved", "Routed"]);
  });

  it("fixtures contain no email addresses or phone numbers", () => {
    const text = JSON.stringify({ CATEGORIES, DEPARTMENTS, NEIGHBOURHOODS, SEEDED_REPORTS }).replace(
      /\d{4}-\d{2}-\d{2}/g,
      "",
    );
    expect(/[^\s@]+@[^\s@]+\.[^\s@]+/.test(text)).toBe(false);
    expect(/\+?\d[\d\s-]{7,}\d/.test(text)).toBe(false);
  });
});
