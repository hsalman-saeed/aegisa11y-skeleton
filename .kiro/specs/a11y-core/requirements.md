# Shared accessible foundation: requirements

## User stories

1. As a developer, I want accessible form fields with bound labels, hints and errors, so that every app built on the foundation is accessible by default.
2. As a developer, I want an error summary that takes focus after a failed submit, so that screen-reader and low-vision users find every error at once.
3. As a developer, I want theme tokens whose colour pairs are checked automatically, so that two apps can look different and both stay readable.
4. As a developer, I want a page shell with a skip link, landmarks and page titles, so that keyboard users can bypass repeated content.
5. As a visitor, I want my unfinished form saved on my device and a way to clear it, so that I do not lose work and I stay in control of my data.
6. As a developer, I want one place for limits and approved wording, so that copy and behaviour never disagree.
7. As a tester, I want demo IDs that are reproducible in test mode, so that test runs repeat exactly.

## Acceptance criteria

- WHEN a field renders THEN its accessible name SHALL equal its visible label.
- WHEN a field has a hint or error THEN it SHALL be linked with `aria-describedby`.
- WHEN a form submit fails THEN focus SHALL move to the error summary, which SHALL link to each field.
- WHEN any theme is built THEN every text pair SHALL be at least 4.5:1 and every focus or border pair at least 3:1, computed exactly.
- WHEN a draft is older than the configured expiry THEN it SHALL be discarded and the user told.
- WHEN stored data is corrupt or from an unknown version THEN it SHALL be discarded safely.
- WHEN "Clear my data" is confirmed THEN every key of that surface SHALL be removed and nothing else.
- WHEN an ID is generated THEN it SHALL be `DEMO-CIV-` or `DEMO-CLN-` plus four Crockford base32 characters, unique among existing records.
- WHEN a seed is given THEN the ID sequence SHALL be identical on every run.
