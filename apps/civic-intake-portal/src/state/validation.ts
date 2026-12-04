/**
 * Validation for the civic report form. Each step returns a map from
 * field id to an error message; an empty map means the step is valid.
 * Messages say what to do, in plain words.
 */
import { DESCRIPTION_MAX_CHARS, LOCATION_MAX_CHARS } from "@aegis/a11y-core";
import { CATEGORIES, NEIGHBOURHOODS, SEVERITIES, type RequestType, type SeverityId } from "../fixtures/civic-fixtures";

export interface TypeAnswers {
  requestType: RequestType | "";
  categoryId: string;
}

export interface LocationAnswers {
  location: string;
  neighbourhoodId: string;
  severity: SeverityId | "";
  noticedDate: string;
  noticedTime: string;
}

export interface DetailsAnswers {
  description: string;
  email: string;
}

export type ReportAnswers = TypeAnswers & LocationAnswers & DetailsAnswers;

export type FieldErrors = Readonly<Record<string, string>>;

export const EMPTY_ANSWERS: ReportAnswers = {
  requestType: "",
  categoryId: "",
  location: "",
  neighbourhoodId: "",
  severity: "",
  noticedDate: "",
  noticedTime: "",
  description: "",
  email: "",
};

/** Field ids used by the form, the error summary and the tests. */
export const FIELD_IDS = {
  requestType: "request-type",
  categoryId: "category",
  location: "location",
  neighbourhoodId: "neighbourhood",
  severity: "severity",
  noticed: "noticed",
  description: "description",
  email: "email",
} as const;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const TIME_PATTERN = /^\d{2}:\d{2}$/;

export const validateType = (answers: TypeAnswers): FieldErrors => {
  const errors: Record<string, string> = {};
  if (answers.requestType !== "issue" && answers.requestType !== "permit") {
    errors[FIELD_IDS.requestType] = "Select what kind of request this is";
  }
  const category = CATEGORIES.find((c) => c.id === answers.categoryId);
  if (!category) {
    errors[FIELD_IDS.categoryId] = "Select a category";
  } else if (answers.requestType !== "" && category.requestType !== answers.requestType) {
    errors[FIELD_IDS.categoryId] = "Select a category that matches the kind of request";
  }
  return errors;
};

export const validateLocation = (answers: LocationAnswers): FieldErrors => {
  const errors: Record<string, string> = {};
  const location = answers.location.trim();
  if (location.length === 0) {
    errors[FIELD_IDS.location] = "Enter where the problem is";
  } else if (answers.location.length > LOCATION_MAX_CHARS) {
    errors[FIELD_IDS.location] = "Location must be shorter; remove some characters";
  }
  if (!NEIGHBOURHOODS.some((n) => n.id === answers.neighbourhoodId)) {
    errors[FIELD_IDS.neighbourhoodId] = "Select a neighbourhood";
  }
  if (!SEVERITIES.some((s) => s.id === answers.severity)) {
    errors[FIELD_IDS.severity] = "Select how serious it is";
  }
  const hasDate = answers.noticedDate.length > 0;
  const hasTime = answers.noticedTime.length > 0;
  if ((hasDate && !DATE_PATTERN.test(answers.noticedDate)) || (hasTime && !TIME_PATTERN.test(answers.noticedTime))) {
    errors[FIELD_IDS.noticed] = "Enter a real date and time, or leave both empty";
  } else if (hasTime && !hasDate) {
    errors[FIELD_IDS.noticed] = "Enter the date as well as the time";
  }
  return errors;
};

export const validateDetails = (answers: DetailsAnswers): FieldErrors => {
  const errors: Record<string, string> = {};
  if (answers.description.trim().length === 0) {
    errors[FIELD_IDS.description] = "Describe the problem";
  } else if (answers.description.length > DESCRIPTION_MAX_CHARS) {
    errors[FIELD_IDS.description] = "Description must be shorter; remove some characters";
  }
  const email = answers.email.trim();
  if (email.length > 0 && !EMAIL_PATTERN.test(email)) {
    errors[FIELD_IDS.email] = "Enter an email address in the correct format, like name@example.com";
  }
  return errors;
};

export const isValid = (errors: FieldErrors): boolean => Object.keys(errors).length === 0;
