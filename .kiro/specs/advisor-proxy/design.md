# Advisor proxy: design

- One server function with two endpoints: `GET /v1/capability` and `POST /v1/advise`.
- Order of checks: request shape and sizes, simulator flag, model and region lock, per-visitor and global limits with idempotency (atomic store), prompt build with escaped untrusted-code blocks, model call with the guardrail and a 30-second timeout, single-JSON extraction and strict schema validation.
- Per-visitor key: SHA-256 of a daily salt and the caller's address, kept for 24 hours. The global daily cap is the real cost control.
- Output tokens per request are capped on the server.
- Nine reason codes: not_configured, unavailable, rate_limited, daily_cap_reached, timeout, guardrail_blocked, validation_failed, input_rejected, simulated_unavailable.
- Every reply carries per-layer outcomes for the Workbench stepper.
