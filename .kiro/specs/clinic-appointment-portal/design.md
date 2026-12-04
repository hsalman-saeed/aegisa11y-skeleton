# Outpatient Clinic Appointment Portal: design

- Layout signature: white header with a teal accent bar, plum focus, rounded corners, split pane (practitioner list beside a time grid), access-needs matrix, printable visit card, and a "Your booking so far" summary panel instead of a step indicator.
- Below 900 px the panes stack and the grid shows one day with "Previous day" and "Next day".
- State machine (pure reducer): Browsing, SlotHeld, DetailsEntered, AccommodationsSet, Reviewing, Booked, then Rescheduled or Cancelled (terminal). Holds expire.
- Data: synthetic clinics, practitioners, administrative appointment types, access-need options and a deterministic slot list in `src/fixtures/`.
- Print stylesheet for the visit card only.

## Correctness properties

- No event sequence reaches Booked without a held time and a review.
- Cancelled is terminal.
- A time has at most one active hold or booking.
- Fixtures contain no health-related fields or wording.
