# Developer Workbench: requirements

The Workbench is a developer tool, not an application.

## User stories

1. As a judge, I want to press one preset and see a drift finding within seconds, with no install.
2. As a developer, I want a guarded AI advisor to draft a fix from the finding, the code and a screenshot of the preview.
3. As a judge, I want to attack the advisor with a prompt injection and see which guardrail stops it.
4. As a judge, I want to switch the AI off and see the tool degrade honestly.

## Acceptance criteria

- WHEN a preset is pressed THEN its expected finding SHALL appear and be announced.
- WHEN a snippet is not safe to render THEN it SHALL never run and checks SHALL report "not safe to render".
- WHEN a snippet is safe THEN it SHALL render only inside the isolated sandbox frame with no network access.
- WHEN "Capture preview" is pressed THEN only the sandbox preview SHALL be captured, within the image size limit, with upload as a fallback.
- WHEN an AI draft arrives THEN it SHALL start unverified, and "Accept" SHALL be enabled only after all deterministic checks pass and the draft has no canary marker, outside address or script construct.
- WHEN a decision is made THEN exactly one audit event SHALL be recorded.
- WHEN the advisor is unavailable or simulated offline THEN the matching approved message SHALL show and no AI text SHALL appear.
- The five-step guardrail stepper SHALL report only what really happened, in text and shape.
