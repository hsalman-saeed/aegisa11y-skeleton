# Advisor proxy: requirements

## User stories

1. As the project owner, I want credentials kept on the server and calls capped, so that keys cannot leak and costs stay bounded.
2. As a developer, I want every reply validated before I see it, so that malformed or unsafe output never reaches the screen.

## Acceptance criteria

- WHEN the guardrail is not configured THEN no model call SHALL be made and the capability SHALL report "not configured".
- WHEN a model or region other than the approved ones is configured THEN the proxy SHALL report "not configured".
- WHEN a visitor exceeds the per-minute or per-day limit THEN the reply SHALL say "rate limited" with a retry time.
- WHEN the shared daily limit is reached THEN every caller SHALL get "daily cap reached" until midnight UTC.
- WHEN a request reuses an idempotency key with the same content THEN the stored reply SHALL return with no new model call; with different content it SHALL be rejected.
- WHEN a reply fails the strict schema THEN it SHALL be discarded and "validation failed" returned.
- WHEN the outage simulator is on THEN the proxy SHALL return "simulated unavailable" without calling the model.
- Errors SHALL never include provider bodies, stack traces, account details or resource names.
- Logs SHALL contain only reason codes, layer outcomes, timing and an opaque request ID.
