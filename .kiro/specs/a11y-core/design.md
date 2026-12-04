# Shared accessible foundation: design

## Public entry

`packages/a11y-core/src/index.ts` is the only import surface for applications.

## Modules

| Folder | Purpose |
|-|-|
| `constants/limits.ts` | Character limits, image size, draft expiry, hold time |
| `constants/copy.ts` | Approved user-facing sentences and the nine advisor availability messages |
| `ids/` | Demo ID generator: Crockford base32, random mode (Web Crypto) and seeded mode (mulberry32) with a committed seed |
| `draft-storage/` | Versioned local storage envelope `{ schemaVersion, savedAt, expiresAt, data }`, ten fixed keys under three surface prefixes, expiry for drafts only, safe discard, clear by surface |
| Later: `fields/`, `error-summary/`, `button/`, `shell/`, `announcer/`, `motion/`, `dialog/`, `menu-tabs/`, `notice/`, `dev-view-switch/`, `summary-list/`, `themes/` | Accessible primitives on Radix UI and three themes from one token table |

## Storage keys

`aegis.civic.v1.draft`, `aegis.civic.v1.reports`, `aegis.civic.v1.prefs`, `aegis.clinic.v1.draft`, `aegis.clinic.v1.bookings`, `aegis.clinic.v1.slotOverlay`, `aegis.clinic.v1.prefs`, `aegis.wb.v1.audit`, `aegis.wb.v1.checklist`, `aegis.wb.v1.prefs`.

## Correctness properties

- Every seeded ID matches the format; the same seed gives the same sequence; IDs drawn against a growing set are unique.
- Any JSON-safe value written to storage reads back unchanged.
- Every theme colour pair meets its contrast minimum.
