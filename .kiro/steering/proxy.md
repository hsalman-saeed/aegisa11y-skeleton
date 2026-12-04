---
inclusion: fileMatch
fileMatchPattern: "services/**"
---

# Advisor proxy rules

- Credentials come only from the host's secret settings. Never read or print them, never log them, never commit them.
- Accept only the approved Amazon Nova Pro model in the approved region or its US cross-region profile. Never a global profile. Anything else reports "not configured".
- Every model call includes the configured Bedrock Guardrail. No guardrail means no call.
- Limits are enforced on the server only: output token cap, per-visitor and global daily caps, request timeout and idempotency. Ignore any limit sent by a client.
- Put untrusted code inside clearly delimited blocks and escape any delimiter text inside it. Validate every model reply with a strict schema that rejects unknown keys. Discard anything that fails.
- Return the same safe response shape to every caller. Never return provider error bodies, stack traces, account details or resource names.
- Log only reason codes, layer outcomes, timing and an opaque request ID.
- The outage simulator returns the unavailable path without calling the model.
