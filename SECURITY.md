# Security Policy

## Design principles

- **Deterministic portals.** The civic and clinic portals contain no AI and make no network calls beyond loading their own files. Anything typed into them stays in the visitor's browser.
- **Secrets stay on the server.** Cloud credentials for the AI advisor exist only in the hosting provider's secret settings, entered by the project owner. They are never committed, never placed in browser code and never shown in screenshots or videos. `.env.example` lists variable names with placeholders only.
- **Least privilege.** The advisor service may call one approved model with one configured guardrail and nothing else. Requests are capped per visitor and per day on the server.
- **AI never decides.** AI suggestions start as unverified drafts. Only deterministic checks and a human reviewer can accept a change.
- **Sandboxed previews.** Code from snippets or AI drafts is rendered only inside an isolated frame with no access to the page and no network access, and only after a strict safety check of its structure.
- **Made-up data only.** All names, places and records in this repository are synthetic. Please do not enter real personal information into the demos.
- **Read-only editor hooks.** Automation hooks run checks only. They never edit, commit or push files.

## Automated safety scans

`npm run scan` checks public files for leaked credentials, private planning identifiers, guarantee or compliance claims, health-related fields in the clinic portal, endorsement claims, dynamic code execution outside the sandbox and event or tool branding, and confirms that private documents, environment files and local IDE settings are git-ignored and untracked. Scans report file and line only and never print matched values.

## Reporting a vulnerability

Please do not open a public issue for a security problem. Use GitHub's private vulnerability reporting for this repository ("Security" tab, "Report a vulnerability") and include steps to reproduce. Reports are acknowledged as soon as possible, and fixes are credited to the reporter if they wish.

## Scope

In scope: this repository's code, configuration and the deployed demo sites. Out of scope: third-party services and denial-of-service testing against the shared demo.
