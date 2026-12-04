/**
 * Deterministic department routing. Each category maps to exactly one
 * department through a fixed table. Unknown categories go to General
 * Services. Severity only sets the priority label.
 */
import {
  CATEGORIES,
  DEPARTMENTS,
  GENERAL_SERVICES_ID,
  SEVERITIES,
  type Department,
  type SeverityId,
} from "./civic-fixtures";

export interface RoutingResult {
  departmentId: string;
  departmentName: string;
  priorityLabel: string;
  showsEmergencyNotice: boolean;
}

const departmentById = new Map<string, Department>(DEPARTMENTS.map((d) => [d.id, d]));
const categoryToDepartment = new Map<string, string>(CATEGORIES.map((c) => [c.id, c.departmentId]));

const generalServices = (): Department => {
  const department = departmentById.get(GENERAL_SERVICES_ID);
  if (!department) {
    throw new Error("Routing table is missing the General Services department.");
  }
  return department;
};

export const routeReport = (categoryId: string, severityId: SeverityId): RoutingResult => {
  const mappedId = categoryToDepartment.get(categoryId);
  const department = (mappedId !== undefined ? departmentById.get(mappedId) : undefined) ?? generalServices();
  const severity = SEVERITIES.find((s) => s.id === severityId);
  return {
    departmentId: department.id,
    departmentName: department.name,
    priorityLabel: severity?.priorityLabel ?? "Medium",
    showsEmergencyNotice: severity?.showsEmergencyNotice ?? false,
  };
};
