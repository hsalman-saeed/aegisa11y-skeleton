# Civic Service Intake Portal: design

- Layout signature: navy and amber civic theme, square corners, stepped wizard, data-table status board (stacked list below 600 px).
- Routes: home, report steps, check your answers, confirmation, status board, not found.
- State machine (pure reducer): Draft, TypeSelected, DetailsEntered, Reviewing, Submitted. "Back" never loses entered values. Submitted is shown as "Received".
- Data: synthetic categories, departments, severities, neighbourhoods and seeded reports in `src/fixtures/`. Routing is a pure function over the fixed table.
- Storage: shared draft storage with the civic keys.

## Correctness properties

- No event sequence reaches Submitted without passing Reviewing.
- Routing is total: every category maps to exactly one department; unknown input maps to General Services.
- Routing is deterministic: the same input always gives the same result.
