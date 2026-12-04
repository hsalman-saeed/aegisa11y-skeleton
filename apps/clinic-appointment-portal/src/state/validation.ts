/**
 * Validation for the administrative booking form. Contact details and
 * optional access needs only; the portal never asks about health.
 */
import { ACCESS_NOTE_MAX_CHARS } from "@aegis/a11y-core";
import { ACCOMMODATION_OPTIONS, INTERPRETER_LANGUAGES } from "../fixtures/clinic-fixtures";

export interface Contact {
  fullName: string;
  email: string;
  phone: string;
}

export interface AccessNeeds {
  needs: string[];
  language: string;
  note: string;
}

export type FieldErrors = Readonly<Record<string, string>>;

export const EMPTY_CONTACT: Contact = { fullName: "", email: "", phone: "" };
export const EMPTY_ACCESS: AccessNeeds = { needs: [], language: "", note: "" };

export const FIELD_IDS = {
  clinicId: "clinic",
  appointmentTypeId: "appointment-type",
  practitionerId: "practitioner",
  fullName: "full-name",
  email: "email",
  phone: "phone",
  needs: "needs-communication",
  language: "language",
  note: "access-note",
  reference: "reference",
} as const;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_PATTERN = /^[0-9 +()-]{6,20}$/;
export const NAME_MAX_CHARS = 100;

export const validateContact = (c: Contact): FieldErrors => {
  const errors: Record<string, string> = {};
  const name = c.fullName.trim();
  if (name.length === 0) errors[FIELD_IDS.fullName] = "Enter your full name";
  else if (name.length > NAME_MAX_CHARS) errors[FIELD_IDS.fullName] = "Full name must be shorter; remove some characters";
  const email = c.email.trim();
  if (email.length === 0) errors[FIELD_IDS.email] = "Enter an email address";
  else if (!EMAIL_PATTERN.test(email)) errors[FIELD_IDS.email] = "Enter an email address in the correct format, like name@example.com";
  const phone = c.phone.trim();
  if (phone.length > 0 && !PHONE_PATTERN.test(phone)) {
    errors[FIELD_IDS.phone] = "Enter a phone number using only numbers, spaces and + ( ) -";
  }
  return errors;
};

const OPTION_IDS = new Set(ACCOMMODATION_OPTIONS.map((o) => o.id));
const LANGUAGE_OPTIONS = ACCOMMODATION_OPTIONS.filter((o) => o.needsLanguage).map((o) => o.id);

export const needsLanguage = (needs: readonly string[]): boolean => needs.some((id) => LANGUAGE_OPTIONS.includes(id));

export const validateAccess = (a: AccessNeeds): FieldErrors => {
  const errors: Record<string, string> = {};
  if (!a.needs.every((id) => OPTION_IDS.has(id)) || new Set(a.needs).size !== a.needs.length) {
    errors[FIELD_IDS.needs] = "Choose from the listed options";
  }
  if (needsLanguage(a.needs) && !INTERPRETER_LANGUAGES.includes(a.language)) {
    errors[FIELD_IDS.language] = "Select the language you need an interpreter for";
  }
  if (!needsLanguage(a.needs) && a.language !== "") {
    errors[FIELD_IDS.language] = "Choose an interpreter before selecting a language";
  }
  if (a.note.length > ACCESS_NOTE_MAX_CHARS) {
    errors[FIELD_IDS.note] = "Your note must be shorter; remove some characters";
  }
  return errors;
};

export const isValid = (errors: FieldErrors): boolean => Object.keys(errors).length === 0;
