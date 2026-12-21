import { AuditDrawer, type GateItem } from "@aegis/a11y-core";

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

const QUALITY_GATES: readonly GateItem[] = [
  { name: "Drift checks", description: "npm run drift checks every portal file against the shared foundation and exits 1 on a blocking finding." },
  { name: "Safety scans", description: "npm run scan checks public files for secrets, claims, dynamic code and private files." },
  { name: "Browser tests", description: "Playwright runs every core flow in Chromium and fails on any request to another origin." },
];

const PORTAL_RULES: readonly GateItem[] = [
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
      qualityGates={QUALITY_GATES}
      portalRules={PORTAL_RULES}
    />
  );
}
