---
inclusion: fileMatch
fileMatchPattern: "apps/**"
---

# Portal rules

These rules apply to both applications in `apps/`.

- No runtime AI and no network requests other than loading the app's own files. Do not import any HTTP client.
- Show the synthetic-data banner on every page: "Demo service with made-up data. Do not enter real personal information."
- Store drafts, local records and preferences only through the shared draft storage helper. Drafts expire after the configured number of days. Offer "Clear my data".
- Demo IDs come from the shared ID generator (`DEMO-CIV-` or `DEMO-CLN-` plus four characters).
- No Halloween or ghost decoration in the public views.
- With the developer view off, no developer element is in the page or the tab order.

## Civic portal

Stepped report form (type and category, location and severity, description and contact, then check your answers), confirmation with a tracking ID, and a filterable public status board. Routing to a department comes from the fixed routing table. "Urgent hazard" shows the emergency notice.

## Clinic portal

Administrative booking only. Choose a clinic and appointment type, then a practitioner and a time in a keyboard-operable grid, then contact details, optional access needs, review, and a printable visit card. Reschedule and cancel by booking reference. Never add fields about health. Show the non-diagnostic notice on every page.
