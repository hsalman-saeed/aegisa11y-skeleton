# Civic Service Intake Portal: requirements

## User stories

1. As a resident using only a keyboard, I want to report a problem in clear steps, so that it reaches the right team.
2. As a resident, I want a tracking ID after submitting, so that I can check the status later.
3. As a resident, I want to filter a public status board and search by tracking ID.

## Acceptance criteria

- WHEN the resident starts a report THEN the form SHALL show "Step N of 4" in text for: type and category, location and severity, description and contact, check your answers.
- WHEN a step is invalid and "Continue" is pressed THEN the error summary SHALL appear and take focus.
- WHEN "Urgent hazard" is selected THEN the emergency notice SHALL appear.
- WHEN a category is chosen THEN the department SHALL come from the fixed routing table, and unknown categories SHALL go to General Services.
- WHEN the report is submitted THEN exactly one report SHALL be created with a demo tracking ID, shown and announced.
- WHEN filters change on the board THEN the result count SHALL be announced and status SHALL be shown in text and shape.
- The portal SHALL make no network requests and SHALL contain no AI.
