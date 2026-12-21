import { AuditDrawer, type GateItem } from "@aegis/a11y-core";

/**
 * Developer-only layer for the clinic portal, loaded with a dynamic import
 * only after the developer view is switched on.
 */

const NOTES: Readonly<Record<string, readonly string[]>> = {
  home: ["Two notices on every page: made-up data, and booking only with no health questions."],
  service: ["Selects have visible labels; a failed Continue shows an error summary that takes focus."],
  time: [
    "The time grid uses one tab stop. Arrow keys, Home and End move between times.",
    "Each time says Available, Taken or Held for you in words, not colour alone.",
    "Below 900 px the grid shows one day with Previous day and Next day buttons. Nothing needs dragging.",
    "Holding, clashes and expiry are announced in a live region without moving focus.",
  ],
  details: ["Contact fields use autocomplete tokens so browsers can fill them in."],
  access: ["Support options are grouped in fieldsets with legends. The note has a live character count."],
  review: ["Answers are listed with Change links that name the answer for screen readers."],
  card: ["Print styles hide the page chrome and keep only the visit card."],
  manage: [
    "Rescheduling keeps the booked time until the new time is confirmed.",
    "Cancelling asks first in a dialog that traps focus and returns it on close.",
  ],
  "not-found": ["The page still has a heading, a title and links back."],
};

const QUALITY_GATES: readonly GateItem[] = [
  { name: "Drift checks", description: "npm run drift checks every portal file against the shared foundation and exits 1 on a blocking finding." },
  { name: "Safety scans", description: "npm run scan checks public files for secrets, claims, dynamic code and private files." },
  { name: "Browser tests", description: "Playwright runs every core flow in Chromium and fails on any request to another origin." },
];

const PORTAL_RULES: readonly GateItem[] = [
  { name: "Accessibility rules", description: "Labels, error summaries, contrast, focus and motion rules for every page." },
  { name: "Portal rules", description: "Administrative booking only, no runtime AI and made-up data only." },
];

export interface DeveloperLayerProps {
  pageKey: string;
  pageTitle: string;
}

export default function DeveloperLayer({ pageKey, pageTitle }: DeveloperLayerProps) {
  return <AuditDrawer pageName={pageTitle} pageNotes={NOTES[pageKey] ?? []} qualityGates={QUALITY_GATES} portalRules={PORTAL_RULES} />;
}
