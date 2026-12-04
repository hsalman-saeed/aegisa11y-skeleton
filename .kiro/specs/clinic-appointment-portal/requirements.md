# Outpatient Clinic Appointment Portal: requirements

## User stories

1. As a patient using only a keyboard, I want to pick a practitioner and a time, so that I can book an appointment.
2. As a patient who needs an interpreter or step-free access, I want to record that need, so that the clinic is prepared.
3. As a patient, I want a printable visit card, and a way to reschedule or cancel.

## Acceptance criteria

- WHEN a practitioner is chosen THEN the time grid SHALL update and announce how many times are available.
- WHEN the patient moves through the grid THEN arrow keys, Home, End and Page keys SHALL work, and each time SHALL be named with date, time and availability.
- WHEN a time is selected THEN it SHALL be held for the configured number of minutes, and an expired hold SHALL return the patient to the grid with a message.
- WHEN access needs are shown THEN every option SHALL be optional and grouped in labelled fieldsets.
- WHEN the booking is confirmed THEN exactly one booking SHALL be created with a demo reference.
- WHEN rescheduling THEN the old time SHALL be freed only after the new one is confirmed.
- The portal SHALL never ask about health, SHALL show the non-diagnostic notice on every page, SHALL make no network requests and SHALL contain no AI.
