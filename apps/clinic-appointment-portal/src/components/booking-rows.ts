import type { SummaryRow } from "@aegis/a11y-core";
import { ACCOMMODATION_OPTIONS, APPOINTMENT_TYPES, CLINICS, PRACTITIONERS } from "../fixtures/clinic-fixtures";
import { findSlot } from "../state/booking-machine";
import type { AccessNeeds, Contact } from "../state/validation";
import { formatSlotStart } from "./format";

export interface BookingDetails {
  clinicId: string;
  appointmentTypeId: string;
  practitionerId: string;
  slotId: string | null;
  contact: Contact | null;
  access: AccessNeeds | null;
}

export const supportText = (access: AccessNeeds | null): string => {
  if (!access || (access.needs.length === 0 && access.note.trim() === "")) return "None requested";
  const labels = access.needs.map((id) => {
    const option = ACCOMMODATION_OPTIONS.find((o) => o.id === id);
    if (!option) return id;
    return option.needsLanguage && access.language ? `${option.label} (${access.language})` : option.label;
  });
  if (access.note.trim()) labels.push(`Note: ${access.note.trim()}`);
  return labels.join("; ");
};

/** Rows for the review page, the visit card and the manage page. */
export const bookingRows = (d: BookingDetails, changeLinks: boolean): SummaryRow[] => {
  const clinic = CLINICS.find((c) => c.id === d.clinicId);
  const type = APPOINTMENT_TYPES.find((t) => t.id === d.appointmentTypeId);
  const practitioner = PRACTITIONERS.find((p) => p.id === d.practitionerId);
  const slot = d.slotId ? findSlot(d.slotId) : undefined;
  const link = (to: string) => (changeLinks ? { changeTo: to } : {});
  return [
    { key: "Clinic", value: clinic ? `${clinic.name}, ${clinic.addressLine}` : "", ...link("/book") },
    { key: "Appointment", value: type ? `${type.label} (${type.durationMinutes} minutes)` : "", ...link("/book") },
    { key: "With", value: practitioner ? `${practitioner.name}, ${practitioner.roleTitle}` : "", ...link("/book/time") },
    { key: "Date and time", value: slot ? formatSlotStart(slot.start) : "", ...link("/book/time") },
    { key: "Name", value: d.contact?.fullName ?? "", ...link("/book/details") },
    { key: "Email address", value: d.contact?.email ?? "", ...link("/book/details") },
    { key: "Phone number", value: d.contact?.phone.trim() || "Not given", ...link("/book/details") },
    { key: "Support at your visit", value: supportText(d.access), ...link("/book/access") },
  ];
};
