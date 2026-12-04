import { AuditDrawer, type KiroItem } from "@aegis/a11y-core";

/**
 * Developer-only layer for the civic portal. This module is loaded with
 * a dynamic import only after the developer view is switched on.
 */

const PAGE_NOTES: Readonly<Record<string, readonly string[]>> = {
  home: ["Skip link, landmarks and a unique page title.", "The demo-data banner appears on every page."],
  report: [
    "Every field has a visible label bound with for and id.",
    "Hints, errors and character counters are linked with aria-describedby.",
    "A failed step shows an error summary that takes focus and links to each field.",
    "Choosing Urgent hazard shows the emergency notice in words, not colour alone.",
  ],
  check: ["Answers are listed in a description list with Change links that name the answer."],
  done: ["The tracking ID is shown as text, and the page says whether it was saved on this device."],
  status: [
    "The board is a real table with a caption and column headers.",
    "Below 600 px wide each row stacks into a labelled list.",
    "The number of matching reports is announced when filters change.",
  ],
  "not-found": ["The page still has a heading, a title and a way back home."],
};

const KIRO_HOOKS: readonly KiroItem[] = [
  { name: "Drift check on save", description: "Runs npm run drift when an agent saves a file in apps or packages." },
  { name: "Verify scans", description: "Runs the drift check and the safety scans when an agent finishes a turn." },
];

const KIRO_STEERING: readonly KiroItem[] = [
  { name: "Accessibility rules", description: "Labels, error summaries, contrast, focus and motion rules for every page." },
  { name: "Portal rules", description: "No runtime AI, no network requests and made-up data only." },
];

export interface DeveloperLayerProps {
  pageKey: string;
  pageTitle: string;
}

export default function DeveloperLayer({ pageKey, pageTitle }: DeveloperLayerProps) {
  return (
    <AuditDrawer
      pageName={pageTitle}
      pageNotes={PAGE_NOTES[pageKey] ?? []}
      kiroHooks={KIRO_HOOKS}
      kiroSteering={KIRO_STEERING}
    />
  );
}
