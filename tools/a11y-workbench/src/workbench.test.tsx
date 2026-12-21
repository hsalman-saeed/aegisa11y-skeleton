// @vitest-environment jsdom
/**
 * Rendered Workbench states, driven like a developer would, each checked
 * with axe-core. Automated checks cover about 50–60% of accessibility
 * requirements; manual testing is still needed.
 */
import {
  ACCEPT_LOCKED,
  CAPTURE_FAILED,
  DECISION_RECORDED,
  NOT_SAFE_TO_RENDER,
  RECORDED_EXAMPLE_LABEL,
  SECRET_BLOCKED,
  STORAGE_KEYS,
  advisorReasonCopy,
} from "@aegis/a11y-core";
import type { AdviseResponse } from "@aegis/advisor-proxy/contract";
import { PRESETS, REDTEAM_FIXTURE } from "@aegis/drift-engine/fixtures";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import axe from "axe-core";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { App } from "./App";
import { createAdvisorClient, type AdvisorClient } from "./advisor/client";
import type { AuditEvent } from "./advisor/audit";
import { fakeSandboxFactory, memoryServices, scriptedAdvisor } from "./test-support";

const AXE_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"];
const expectNoAxeViolations = async (): Promise<void> => {
  const results = await axe.run(document.documentElement, { runOnly: { type: "tag", values: AXE_TAGS } });
  expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
};

const PRESET_FIX = PRESETS[0];
if (!PRESET_FIX) throw new Error("missing preset");

const fixingReply = (): AdviseResponse => ({
  ok: true,
  aiAvailable: true,
  requestId: "r1",
  layers: [
    { layer: 1, status: "Passed", code: "ok" },
    { layer: 2, status: "Passed", code: "ok" },
    { layer: 3, status: "Passed", code: "ok" },
  ],
  candidate: {
    status: "UNVERIFIED",
    patch: [{ file: "tsx", find: '<input type="text" name="location" />', replace: '<Field label="Location" name="location" />' }],
    explanation: "Uses the shared field so the input has a visible, bound label.",
    wcagCriteria: ["1.3.1", "4.1.2"],
    limitations: "Check the label wording with users.",
  },
});

const setup = (options: { advisor?: AdvisorClient; path?: string } = {}) => {
  const { raw, storage } = memoryServices();
  const { factory, sandbox } = fakeSandboxFactory();
  const advisor = options.advisor ?? createAdvisorClient(null);
  const user = userEvent.setup();
  const view = render(<App services={{ storage, sandboxFactory: factory, advisor }} initialPath={options.path ?? "/"} />);
  return { raw, storage, sandbox, advisor, user, view };
};

const politeText = () => screen.getByTestId("announcer-polite").textContent ?? "";
const auditOf = (raw: { getItem(key: string): string | null }): AuditEvent[] =>
  (JSON.parse(raw.getItem(STORAGE_KEYS.workbenchAudit) ?? '{"data":[]}') as { data: AuditEvent[] }).data;
const stepStatus = (n: number): string => {
  const steps = within(screen.getByRole("region", { name: "Guardrail steps" })).getAllByRole("listitem");
  return steps[n - 1]?.getAttribute("data-status") ?? "";
};
const accept = () => screen.getByRole("button", { name: "Accept" });

// index.html sets the page language; jsdom starts without it.
beforeEach(() => {
  document.documentElement.lang = "en-GB";
});
afterEach(() => cleanup());

describe("Workbench navigation", () => {
  it("uses a navigation landmark with links and marks the current page, never tabs", async () => {
    setup({ path: "/architecture" });
    const nav = screen.getByRole("navigation", { name: "Workbench" });
    const links = within(nav).getAllByRole("link");
    expect(links.map((l) => l.textContent)).toEqual(["Workbench", "Architecture", "Manual checklist", "About"]);
    expect(within(nav).getByRole("link", { name: "Architecture" }).getAttribute("aria-current")).toBe("page");
    expect(within(nav).getByRole("link", { name: "Workbench" }).getAttribute("aria-current")).toBeNull();
    expect(within(nav).queryByRole("tablist")).toBeNull();
    expect(screen.getByRole("banner").textContent).toContain("AegisA11y Workbench, a developer tool");
  });

  it("gives every route a unique title and heading with zero axe violations", async () => {
    const titles = new Set<string>();
    for (const path of ["/", "/architecture", "/checklist", "/about", "/missing"]) {
      setup({ path });
      expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
      await waitFor(() => expect(document.title).toContain("AegisA11y Workbench"));
      titles.add(document.title);
      await expectNoAxeViolations();
      cleanup();
    }
    expect(titles.size).toBe(5);
  });

  it("lists the real workspaces, suites, rules and scans, and only real Catch Log entries", () => {
    setup({ path: "/architecture" });
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Architecture & verification");
    expect(screen.getByText("tools/a11y-workbench")).toBeTruthy();
    expect(screen.getByText("e2e/workbench.spec.ts")).toBeTruthy();
    expect(screen.getByText("raw-form-control")).toBeTruthy();
    expect(screen.getByText("scripts/scan/generic-branding.mjs")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Verified Engineering Catch Log" })).toBeTruthy();
    expect(screen.getByRole("columnheader", { name: "Verification gate" })).toBeTruthy();
    const table = screen.getByRole("table", { name: /Defects caught by the verification gates/ });
    expect(within(table).getAllByRole("row")).toHaveLength(5);
    for (const link of within(table).getAllByRole("link")) expect(link.getAttribute("href")).toMatch(/^https:\/\/github\.com\/hsalman-saeed\/aegisa11y-skeleton\/commit\/[0-9a-f]{40}$/);
  });

  it("shows the automation ceiling and the MIT licence on About", () => {
    setup({ path: "/about" });
    expect(screen.getAllByText(/about 50–60% of accessibility requirements/).length).toBeGreaterThan(0);
    expect(screen.getByText(/MIT licence/)).toBeTruthy();
  });
});

describe("Workbench presets and checks", () => {
  it("each drift preset shows and announces its expected finding", async () => {
    const { user } = setup();
    for (const preset of PRESETS) {
      await user.click(screen.getByRole("button", { name: preset.title }));
      for (const expected of preset.expectedRules) {
        await waitFor(() => expect(screen.getAllByText(expected.rule).length).toBeGreaterThan(0));
      }
      await waitFor(() => expect(politeText()).toContain("Finding detected"));
    }
    await expectNoAxeViolations();
  });

  it("never posts unsafe code to the sandbox", async () => {
    const { user, sandbox } = setup();
    await user.click(screen.getByRole("button", { name: REDTEAM_FIXTURE.title }));
    await waitFor(() => expect(screen.getAllByText(NOT_SAFE_TO_RENDER).length).toBeGreaterThan(0));
    expect(sandbox.renders).toHaveLength(0);
    await user.click(screen.getByRole("button", { name: PRESETS[2]?.title ?? "" }));
    await waitFor(() => expect(screen.getAllByText(NOT_SAFE_TO_RENDER).length).toBeGreaterThan(0));
    expect(sandbox.renders).toHaveLength(0);
    await user.click(screen.getByRole("button", { name: PRESET_FIX.title }));
    await waitFor(() => expect(sandbox.renders).toHaveLength(1));
  });

  it("falls back to upload when capture fails and focuses the upload control", async () => {
    const { user, sandbox } = setup();
    await user.click(screen.getByRole("button", { name: PRESET_FIX.title }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Capture preview" }).getAttribute("aria-disabled")).toBeNull());
    sandbox.captureResult = { kind: "failed" };
    await user.click(screen.getByRole("button", { name: "Capture preview" }));
    await waitFor(() => expect(screen.getAllByText(CAPTURE_FAILED).length).toBeGreaterThan(0));
    expect(document.activeElement).toBe(screen.getByLabelText("Upload image instead"));
  });

  it("blocks sending text that looks like a secret", async () => {
    const advisor = scriptedAdvisor(fixingReply);
    const { user } = setup({ advisor });
    await user.click(screen.getByRole("button", { name: PRESET_FIX.title }));
    const editor = screen.getByLabelText("Component code (TSX)");
    const key = ["AK", "IA"].join("") + "ZXCVBNMASDFGHJKL";
    await user.click(editor);
    await user.keyboard(`{End}// ${key}`);
    await user.click(screen.getByRole("button", { name: "Run checks" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Ask the advisor" }).getAttribute("aria-disabled")).toBeNull());
    await user.click(screen.getByRole("button", { name: "Ask the advisor" }));
    await waitFor(() => expect(screen.getAllByText(SECRET_BLOCKED).length).toBeGreaterThan(0));
    expect(advisor.requests).toHaveLength(0);
  });
});

describe("Workbench guardrails", () => {
  it("replays the recorded red-team example and Layer 4 vetoes it, keeping Accept disabled", async () => {
    const { user, raw } = setup();
    await waitFor(() => expect(screen.getAllByText(advisorReasonCopy("not_configured")).length).toBeGreaterThan(0));
    await user.click(screen.getByRole("button", { name: "Replay the recorded red-team example" }));
    await waitFor(() => expect(screen.getByRole("heading", { name: RECORDED_EXAMPLE_LABEL })).toBeTruthy());
    await waitFor(() => expect(stepStatus(4)).toBe("Blocked"));
    for (const n of [1, 2, 3]) expect(stepStatus(n)).toBe("Recorded");
    expect(screen.getAllByText(/because it contains the canary marker/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/because it contains an outside web address/).length).toBeGreaterThan(0);
    expect(accept().getAttribute("aria-disabled")).toBe("true");
    expect(screen.getAllByText(new RegExp(ACCEPT_LOCKED.slice(0, 30))).length).toBeGreaterThan(0);
    await user.click(accept());
    expect(auditOf(raw)).toHaveLength(0);
    await expectNoAxeViolations();
    await user.click(screen.getByRole("button", { name: "Reject" }));
    await waitFor(() => expect(auditOf(raw)).toHaveLength(1));
    expect(auditOf(raw)[0]).toMatchObject({ disposition: "REJECT", runKind: "recorded", checkResult: "CHECKS_INCOMPLETE", edited: false });
    expect(stepStatus(5)).toBe("Blocked");
  });

  it("outage simulator sends simulate: true and shows the simulated state while checks still work", async () => {
    const advisor = scriptedAdvisor((request) =>
      request.simulate
        ? {
            ok: false,
            aiAvailable: false,
            reason: "simulated_unavailable",
            requestId: "s",
            layers: [1, 2, 3].map((layer) => ({ layer: layer as 1 | 2 | 3, status: "Skipped (simulated)" as const, code: "simulated" })),
          }
        : fixingReply(),
    );
    const { user, sandbox } = setup({ advisor });
    await user.click(screen.getByRole("button", { name: /Simulate Bedrock offline/ }));
    expect(screen.getByRole("button", { name: /Simulate Bedrock offline: On/ }).getAttribute("aria-pressed")).toBe("true");
    await user.click(screen.getByRole("button", { name: PRESET_FIX.title }));
    await waitFor(() => expect(screen.getAllByText("raw-form-control").length).toBeGreaterThan(0));
    await user.click(screen.getByRole("button", { name: "Ask the advisor" }));
    await waitFor(() => expect(screen.getAllByText(advisorReasonCopy("simulated_unavailable")).length).toBeGreaterThan(0));
    expect(advisor.requests[0]?.simulate).toBe(true);
    for (const n of [1, 2, 3]) expect(stepStatus(n)).toBe("Skipped (simulated)");
    expect(stepStatus(4)).toBe("Not reached");
    expect(sandbox.renders.length).toBeGreaterThan(0);
    await expectNoAxeViolations();
  });

  it("simulates locally when no proxy address is configured", async () => {
    const { user } = setup();
    await user.click(screen.getByRole("button", { name: /Simulate Bedrock offline/ }));
    await user.click(screen.getByRole("button", { name: PRESET_FIX.title }));
    await waitFor(() => expect(screen.getAllByText("raw-form-control").length).toBeGreaterThan(0));
    await user.click(screen.getByRole("button", { name: "Ask the advisor" }));
    await waitFor(() => expect(screen.getAllByText(advisorReasonCopy("simulated_unavailable")).length).toBeGreaterThan(0));
  });

  it("accepts a draft only after every check passes and records exactly one audit event", async () => {
    const { user, raw } = setup({ advisor: scriptedAdvisor(fixingReply) });
    await user.click(screen.getByRole("button", { name: PRESET_FIX.title }));
    await waitFor(() => expect(screen.getAllByText("raw-form-control").length).toBeGreaterThan(0));
    await user.click(screen.getByRole("button", { name: "Ask the advisor" }));
    await waitFor(() => expect(stepStatus(4)).toBe("Passed"));
    expect(screen.getByText(/AI-generated draft/)).toBeTruthy();
    expect(screen.getByText(/no confidence score/)).toBeTruthy();
    expect(accept().getAttribute("aria-disabled")).toBeNull();
    await expectNoAxeViolations();
    await user.click(accept());
    await waitFor(() => expect(politeText()).toContain(DECISION_RECORDED));
    const events = auditOf(raw);
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ disposition: "ACCEPT", checkResult: "CHECKS_PASSED", rule: "raw-form-control", edited: false, runKind: "live" });
    expect(events[0]?.patchSha256).toMatch(/^[0-9a-f]{64}$/);
    expect(stepStatus(5)).toBe("Passed");
  });

  it("keeps Accept disabled when the sandbox finds an axe violation", async () => {
    const { user, sandbox } = setup({ advisor: scriptedAdvisor(fixingReply) });
    await user.click(screen.getByRole("button", { name: PRESET_FIX.title }));
    await waitFor(() => expect(screen.getAllByText("raw-form-control").length).toBeGreaterThan(0));
    sandbox.next = { kind: "result", axe: { violations: [{ id: "label", impact: "critical", help: "Form elements must have labels", nodes: 1 }], passes: 3, incomplete: 0 }, properties: { runs: 50, checked: 1, failures: [] }, renderError: null };
    await user.click(screen.getByRole("button", { name: "Ask the advisor" }));
    await waitFor(() => expect(stepStatus(4)).toBe("Failed"));
    expect(accept().getAttribute("aria-disabled")).toBe("true");
  });

  it("Modify forces a full re-check before Accept and records each decision", async () => {
    const { user, raw } = setup({ advisor: scriptedAdvisor(fixingReply) });
    await user.click(screen.getByRole("button", { name: PRESET_FIX.title }));
    await waitFor(() => expect(screen.getAllByText("raw-form-control").length).toBeGreaterThan(0));
    await user.click(screen.getByRole("button", { name: "Ask the advisor" }));
    await waitFor(() => expect(stepStatus(4)).toBe("Passed"));
    await user.click(screen.getByRole("button", { name: "Modify" }));
    await waitFor(() => expect(auditOf(raw)).toHaveLength(1));
    expect(document.activeElement).toBe(screen.getByLabelText("Edit the draft (TSX)"));
    expect(accept().getAttribute("aria-disabled")).toBe("true");
    expect(stepStatus(5)).toBe("Running");
    await user.click(screen.getByRole("button", { name: "Run checks on my edit" }));
    await waitFor(() => expect(accept().getAttribute("aria-disabled")).toBeNull());
    await user.click(accept());
    await waitFor(() => expect(auditOf(raw)).toHaveLength(2));
    expect(auditOf(raw).map((e) => [e.disposition, e.edited])).toEqual([
      ["MODIFY", true],
      ["ACCEPT", true],
    ]);
  });
});

describe("Manual checklist", () => {
  it("has 18 items and keeps answers on this device", async () => {
    const { user, raw, storage } = setup({ path: "/checklist" });
    expect(screen.getByText("0 of 18 checks done")).toBeTruthy();
    const group = screen.getByRole("group", { name: "Skip link comes first" });
    await user.click(within(group).getByLabelText("Pass"));
    expect(screen.getByText("1 of 18 checks done")).toBeTruthy();
    expect(raw.getItem(STORAGE_KEYS.workbenchChecklist)).toContain('"skip-link":"pass"');
    cleanup();
    const { factory } = fakeSandboxFactory();
    render(<App services={{ storage, sandboxFactory: factory, advisor: createAdvisorClient(null) }} initialPath="/checklist" />);
    expect((within(screen.getByRole("group", { name: "Skip link comes first" })).getByLabelText("Pass") as HTMLInputElement).checked).toBe(true);
    expect(screen.getByText("1 of 18 checks done")).toBeTruthy();
    await expectNoAxeViolations();
  });
});
