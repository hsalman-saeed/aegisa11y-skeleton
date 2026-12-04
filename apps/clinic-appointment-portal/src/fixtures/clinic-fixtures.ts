/**
 * Synthetic clinic data for an administrative booking demo.
 * Every clinic, person and time here is made up. The portal handles
 * administrative booking details only and never asks about health.
 */

export interface Clinic {
  id: string;
  name: string;
  addressLine: string;
  accessFeatures: readonly string[];
}

export interface Practitioner {
  id: string;
  clinicId: string;
  name: string;
  roleTitle: string;
  languages: readonly string[];
}

export interface AppointmentType {
  id: string;
  label: string;
  durationMinutes: number;
}

export interface AccommodationOption {
  id: string;
  group: "Communication" | "Getting around" | "Environment";
  label: string;
  /** When true, the form also asks which language is needed. */
  needsLanguage: boolean;
}

export interface Slot {
  id: string;
  clinicId: string;
  practitionerId: string;
  /** Local date and time in ISO-8601 form, e.g. 2027-01-11T09:00. */
  start: string;
  available: boolean;
}

export const CLINICS: readonly Clinic[] = [
  {
    id: "riverside",
    name: "Riverside Community Clinic",
    addressLine: "12 Willow Lane, Brookfield (fictional)",
    accessFeatures: ["Step-free entrance", "Accessible toilet", "Hearing loop at reception"],
  },
  {
    id: "northgate",
    name: "Northgate Neighbourhood Clinic",
    addressLine: "4 Station Row, Cedar Point (fictional)",
    accessFeatures: ["Step-free entrance", "Quiet waiting area", "Large-print signage"],
  },
];

export const PRACTITIONERS: readonly Practitioner[] = [
  { id: "p-amara", clinicId: "riverside", name: "Amara Okafor", roleTitle: "General practitioner", languages: ["English", "Igbo"] },
  { id: "p-tomas", clinicId: "riverside", name: "Tomas Lindqvist", roleTitle: "Practice nurse", languages: ["English", "Swedish"] },
  { id: "p-farah", clinicId: "northgate", name: "Farah Siddiqui", roleTitle: "General practitioner", languages: ["English", "Urdu", "Punjabi"] },
  { id: "p-wei", clinicId: "northgate", name: "Wei Zhang", roleTitle: "Physiotherapist", languages: ["English", "Mandarin"] },
];

export const APPOINTMENT_TYPES: readonly AppointmentType[] = [
  { id: "standard", label: "Standard appointment", durationMinutes: 15 },
  { id: "long", label: "Long appointment", durationMinutes: 30 },
  { id: "new-registration", label: "New patient registration", durationMinutes: 20 },
  { id: "paperwork", label: "Forms and paperwork", durationMinutes: 15 },
];

export const ACCOMMODATION_OPTIONS: readonly AccommodationOption[] = [
  { id: "interpreter", group: "Communication", label: "Spoken language interpreter", needsLanguage: true },
  { id: "asl-interpreter", group: "Communication", label: "ASL interpreter", needsLanguage: false },
  { id: "large-print", group: "Communication", label: "Large-print summary", needsLanguage: false },
  { id: "step-free", group: "Getting around", label: "Step-free entrance", needsLanguage: false },
  { id: "wheelchair", group: "Getting around", label: "Wheelchair space in the waiting area", needsLanguage: false },
  { id: "quiet-room", group: "Environment", label: "Quiet waiting area", needsLanguage: false },
];

export const INTERPRETER_LANGUAGES: readonly string[] = [
  "Arabic",
  "Mandarin",
  "Polish",
  "Punjabi",
  "Somali",
  "Spanish",
  "Urdu",
];

/** One fictional week in January 2027, Monday to Friday. */
export const DEMO_DATES: readonly string[] = [
  "2027-01-11",
  "2027-01-12",
  "2027-01-13",
  "2027-01-14",
  "2027-01-15",
];

export const DEMO_TIMES: readonly string[] = ["09:00", "09:30", "10:00", "10:30", "11:00", "14:00", "14:30", "15:00"];

/**
 * Builds the slot list deterministically. A fixed pattern marks some
 * slots as already taken so the "time was just taken" path can be shown.
 */
export const buildSlots = (): Slot[] => {
  const slots: Slot[] = [];
  PRACTITIONERS.forEach((practitioner, pIndex) => {
    DEMO_DATES.forEach((date, dIndex) => {
      DEMO_TIMES.forEach((time, tIndex) => {
        const taken = (pIndex + dIndex * 3 + tIndex * 5) % 4 === 0;
        slots.push({
          id: `${practitioner.id}-${date}-${time.replace(":", "")}`,
          clinicId: practitioner.clinicId,
          practitionerId: practitioner.id,
          start: `${date}T${time}`,
          available: !taken,
        });
      });
    });
  });
  return slots;
};

export const SLOTS: readonly Slot[] = buildSlots();
