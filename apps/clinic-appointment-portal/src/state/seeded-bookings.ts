import type { BookingRecord } from "./booking-machine";

/**
 * One made-up booking so the manage page can be tried without booking
 * first. The person, contact details and reference are all fictional.
 */
export const SEEDED_BOOKINGS: readonly BookingRecord[] = [
  {
    reference: "DEMO-CLN-7K2M",
    clinicId: "northgate",
    appointmentTypeId: "standard",
    practitionerId: "p-wei",
    slotId: "p-wei-2027-01-14-1000",
    contact: { fullName: "Alex Morgan", email: "alex.morgan@example.com", phone: "" },
    access: { needs: ["quiet-room"], language: "", note: "" },
    status: "booked",
    previousSlotId: null,
  },
];
