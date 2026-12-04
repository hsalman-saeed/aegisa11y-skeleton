import { AuditDrawer, type KiroItem } from "@aegis/a11y-core";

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

const KIRO_HOOKS: readonly KiroItem[] = [
  { name: "Drift check on save", description: "Runs npm run drift when an agent saves a file in apps or packages." },
  { name: "Verify scans", description: "Runs the drift check and the safety scans when an agent finishes a turn." },
];

const KIRO_STEERING: readonly KiroItem[] = [
  { name: "Accessibility rules", description: "Labels, error summaries, contrast, focus and motion rules for every page." },
  { name: "Portal rules", description: "Administrative booking only, no runtime AI and made-up data only." },
];

export interface DeveloperLayerProps {
  pageKey: string;
  pageTitle: string;
}

export default function DeveloperLayer({ pageKey, pageTitle }: DeveloperLayerProps) {
  return <AuditDrawer pageName={pageTitle} pageNotes={NOTES[pageKey] ?? []} kiroHooks={KIRO_HOOKS} kiroSteering={KIRO_STEERING} />;
}
