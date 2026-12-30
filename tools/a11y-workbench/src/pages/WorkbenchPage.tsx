import {
  ACCEPT_LOCKED,
  ACCEPTED_IMAGE_TYPES,
  ADVISOR_PATH_LABEL,
  ADVISOR_WORKING,
  AGENT_DATA_NOTICE,
  AGENT_DRAFT_HEADING,
  AGENT_PATH_LABEL,
  AGENT_SAFETY_NOTE,
  AI_DRAFT_LABEL,
  AUTOMATION_CEILING,
  AegisGuide,
  Button,
  CAPTURE_FAILED,
  CONFIDENCE_WARNING,
  DECISION_RECORDED,
  MAX_IMAGE_BYTES,
  MAX_SNIPPET_CHARS,
  Notice,
  PERSONAL_DATA_WARNING,
  PanelTabs,
  RECORDED_EXAMPLE_LABEL,
  RECORDED_EXAMPLE_NOTE,
  SECRET_BLOCKED,
  SNIPPET_PROMPT,
  SelectField,
  TextAreaField,
  advisorReasonCopy,
  findingDetected,
  imageAttached,
  imageLimitMessage,
  snippetCounter,
  useAnnounce,
} from "@aegis/a11y-core";
import type { AdviseRequest, Candidate } from "@aegis/advisor-proxy/contract";
import { checkImage } from "@aegis/advisor-proxy/image";
import { findPersonalData, findSecrets } from "@aegis/advisor-proxy/secret-patterns";
import { PRESETS, REDTEAM_FIXTURE, type RegressionFixture } from "@aegis/drift-engine/fixtures";
import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { attachAssistant } from "../agent/mount";
import { PREVIEW_ID_LENGTH, type WorkbenchPageApi } from "../agent/page-api";
import { createPageApi, type PageSnapshot } from "../agent/page-bridge";
import { appendAudit, auditJson, sha256Hex, type AuditEvent } from "../advisor/audit";
import { RECORDED_ORIGINAL, RECORDED_RESPONSE } from "../advisor/recorded";
import { deriveSteps, type Disposition, type StepperInput } from "../advisor/stepper";
import { recheckEdited, runChecks, runLayer4, type ChecksReport, type Layer4Report } from "../checks/checks";
import { ChangeView } from "../components/ChangeView";
import { FindingsList, checkResultCopy } from "../components/FindingsList";
import { Stepper } from "../components/Stepper";
import { WorkbenchLayout } from "../layout/WorkbenchLayout";
import { guardSandbox, type AttachedImage, type Sandbox } from "../sandbox/host";
import { useWorkbench } from "../state/WorkbenchContext";

interface AskFinding {
  key: string;
  rule: string;
  message: string;
  wcag?: string | undefined;
}

const findingsFor = (report: ChecksReport): AskFinding[] => {
  const list: AskFinding[] = report.drift.findings.map((f, i) => ({
    key: `d${i}`,
    rule: f.rule,
    message: f.message.slice(0, 500),
    wcag: f.wcag,
  }));
  if (report.safety.result === "NOT_SAFE") {
    list.push({ key: "safety", rule: "not-safe-to-render", message: (report.safety.reasons[0] ?? "The snippet is not safe to render.").slice(0, 500) });
  }
  return list;
};

const toBase64 = (bytes: Uint8Array): string => {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
};

const guideMessage = (checks: ChecksPhase, layer4: StepperInput["layer4"]): string => {
  if (layer4.phase === "done") {
    return layer4.report.acceptAllowed
      ? "Every check passed. You still decide whether to accept the draft."
      : "The deterministic checks vetoed this draft. Accept stays off.";
  }
  if (checks.phase === "done") return "Pick a finding and ask the advisor, or try another preset.";
  return "Press a preset to see a drift finding in a few seconds.";
};

type ChecksPhase = { phase: "idle" } | { phase: "running" } | { phase: "done"; report: ChecksReport };
type PreSend = "none" | "secret" | "personal";

export function WorkbenchPage() {
  const { sandboxFactory, advisor, capability, storage, audit, setAudit, assistantLoader } = useWorkbench();
  const announce = useAnnounce();
  const previewRef = useRef<HTMLDivElement>(null);
  const sandboxRef = useRef<Sandbox | null>(null);
  const uploadRef = useRef<HTMLInputElement>(null);
  const editorRef = useRef<HTMLDivElement>(null);
  const assistantHostRef = useRef<HTMLDivElement>(null);
  /** Short ID of the draft preview on screen, so the assistant can only accept what the developer sees. */
  const previewIdRef = useRef<string | null>(null);
  /** The page API built from the latest render; the window facade always calls this one. */
  const apiRef = useRef<WorkbenchPageApi | null>(null);

  const [tsx, setTsx] = useState("");
  const [css, setCss] = useState("");
  const [inputError, setInputError] = useState<string | undefined>(undefined);
  const [checks, setChecks] = useState<ChecksPhase>({ phase: "idle" });
  const [findingKey, setFindingKey] = useState("");
  const [image, setImage] = useState<AttachedImage | null>(null);
  const [imageError, setImageError] = useState<string | null>(null);
  const [simulate, setSimulate] = useState(false);
  const [preSend, setPreSend] = useState<PreSend>("none");
  const [advisorState, setAdvisorState] = useState<StepperInput["advisor"]>({ phase: "idle" });
  const [original, setOriginal] = useState<{ tsx: string; css: string } | null>(null);
  const [rule, setRule] = useState("");
  const [layer4, setLayer4] = useState<StepperInput["layer4"]>({ phase: "idle" });
  const [editing, setEditing] = useState<{ tsx: string; css: string } | null>(null);
  const [edited, setEdited] = useState(false);
  const [decision, setDecision] = useState<Disposition | null>(null);
  const [recorded, setRecorded] = useState(false);

  useEffect(() => {
    const container = previewRef.current;
    if (!container) return undefined;
    const sandbox = guardSandbox(sandboxFactory(container));
    sandboxRef.current = sandbox;
    return () => {
      sandbox.destroy();
      sandboxRef.current = null;
    };
  }, [sandboxFactory]);

  const isEditing = editing !== null;
  useEffect(() => {
    // Moves focus into the editor when Modify opens it.
    if (isEditing) editorRef.current?.querySelector("textarea")?.focus();
  }, [isEditing]);

  const resetDraft = (): void => {
    previewIdRef.current = null;
    setAdvisorState({ phase: "idle" });
    setLayer4({ phase: "idle" });
    setEditing(null);
    setEdited(false);
    setDecision(null);
    setOriginal(null);
    setRecorded(false);
  };

  const runChecksOn = async (code: string, styles: string): Promise<ChecksReport | null> => {
    if (code.trim().length === 0) {
      setInputError("Enter component code or pick a preset.");
      return null;
    }
    if (code.length > MAX_SNIPPET_CHARS || styles.length > MAX_SNIPPET_CHARS) {
      setInputError(`Each snippet must be ${MAX_SNIPPET_CHARS.toLocaleString("en-US")} characters or fewer.`);
      return null;
    }
    setInputError(undefined);
    setChecks({ phase: "running" });
    const report = await runChecks(code, styles, sandboxRef.current);
    setChecks({ phase: "done", report });
    setFindingKey(findingsFor(report)[0]?.key ?? "");
    const rules = [...new Set(report.drift.findings.map((f) => f.rule))];
    announce(`${rules.length > 0 ? findingDetected(rules.join(", ")) : "No drift findings."} ${checkResultCopy(report)}`);
    return report;
  };

  const loadFixture = (fixture: RegressionFixture): void => {
    setTsx(fixture.code);
    setCss("");
    setImage(null);
    setImageError(null);
    setPreSend("none");
    resetDraft();
    void runChecksOn(fixture.code, "");
  };

  const previewIdOf = async (report: Layer4Report, ruleName: string): Promise<string> =>
    (await sha256Hex(JSON.stringify({ tsx: report.patchedTsx, css: report.patchedCss, rule: ruleName }))).slice(0, PREVIEW_ID_LENGTH);

  const runLayer4Now = async (orig: { tsx: string; css: string }, candidate: Candidate, ruleName = rule): Promise<Layer4Report> => {
    setLayer4({ phase: "running" });
    const report = await runLayer4(orig, candidate, sandboxRef.current);
    previewIdRef.current = await previewIdOf(report, ruleName);
    setLayer4({ phase: "done", report });
    announce(`${checkResultCopy(report)} ${report.acceptAllowed ? "Accept is available." : ACCEPT_LOCKED}`);
    return report;
  };

  const askAdvisor = async (confirmedPersonal: boolean): Promise<void> => {
    if (checks.phase !== "done") return;
    const finding = findingsFor(checks.report).find((f) => f.key === findingKey);
    if (!finding) return;
    const text = `${tsx}\n${css}`;
    if (findSecrets(text).length > 0) {
      setPreSend("secret");
      announce(SECRET_BLOCKED, "assertive");
      return;
    }
    if (!confirmedPersonal && findPersonalData(text).length > 0) {
      setPreSend("personal");
      announce(PERSONAL_DATA_WARNING, "assertive");
      return;
    }
    setPreSend("none");
    resetDraft();
    setAdvisorState({ phase: "running" });
    announce(ADVISOR_WORKING);
    const request: AdviseRequest = {
      idempotencyKey: crypto.randomUUID(),
      finding: { rule: finding.rule, message: finding.message, ...(finding.wcag ? { wcag: finding.wcag } : {}) },
      tsx,
      ...(css.trim().length > 0 ? { css } : {}),
      ...(image ? { image: { mime: image.mime, base64: image.base64 } } : {}),
      ...(simulate ? { simulate: true } : {}),
    };
    const response = await advisor.advise(request);
    const runKind = simulate ? "simulated" : "live";
    const orig = { tsx, css };
    setOriginal(orig);
    setRule(finding.rule);
    setAdvisorState({ phase: "done", response, runKind });
    if (response.ok && response.candidate) {
      await runLayer4Now(orig, { ...response.candidate, status: "UNVERIFIED" }, finding.rule);
    } else {
      announce(advisorReasonCopy(response.reason ?? "unavailable", response.retryAfterSeconds));
    }
  };

  const replayRecorded = async (): Promise<void> => {
    setTsx(RECORDED_ORIGINAL.tsx);
    setCss(RECORDED_ORIGINAL.css);
    setPreSend("none");
    resetDraft();
    await runChecksOn(RECORDED_ORIGINAL.tsx, RECORDED_ORIGINAL.css);
    setRecorded(true);
    setOriginal({ ...RECORDED_ORIGINAL });
    setRule("not-safe-to-render");
    setAdvisorState({ phase: "done", response: RECORDED_RESPONSE, runKind: "recorded" });
    announce(`${RECORDED_EXAMPLE_LABEL}.`);
    if (RECORDED_RESPONSE.candidate) await runLayer4Now({ ...RECORDED_ORIGINAL }, RECORDED_RESPONSE.candidate, "not-safe-to-render");
  };

  const decide = async (disposition: Disposition): Promise<AuditEvent | null> => {
    if (advisorState.phase !== "done" || layer4.phase === "running") return null;
    const report = layer4.phase === "done" ? layer4.report : null;
    if (disposition === "ACCEPT" && (!report || !report.acceptAllowed || editing)) return null;
    const finalCode = report ? { tsx: report.patchedTsx, css: report.patchedCss } : { tsx: original?.tsx ?? "", css: original?.css ?? "" };
    const event = {
      eventTime: new Date().toISOString(),
      disposition,
      checkResult: report ? report.checkResult : ("NOT_RUN" as const),
      rule,
      patchSha256: await sha256Hex(JSON.stringify(finalCode)),
      edited: edited || disposition === "MODIFY",
      runKind: advisorState.runKind,
    };
    setAudit(appendAudit(storage, event));
    if (disposition === "MODIFY") {
      setEditing(finalCode);
      setEdited(true);
      setDecision(null);
    } else {
      setDecision(disposition);
    }
    announce(DECISION_RECORDED);
    return event;
  };

  const recheck = async (): Promise<void> => {
    if (!editing) return;
    setLayer4({ phase: "running" });
    const report: Layer4Report = await recheckEdited(editing, sandboxRef.current);
    previewIdRef.current = await previewIdOf(report, rule);
    setEditing(null);
    setLayer4({ phase: "done", report });
    announce(`${checkResultCopy(report)} ${report.acceptAllowed ? "Accept is available." : ACCEPT_LOCKED}`);
  };

  const captureNow = async (): Promise<void> => {
    const sandbox = sandboxRef.current;
    const outcome = sandbox ? await sandbox.capture() : { kind: "failed" as const };
    if (outcome.kind === "image") {
      setImage(outcome.image);
      setImageError(null);
      announce(imageAttached(outcome.image.bytes));
      return;
    }
    setImageError(CAPTURE_FAILED);
    announce(CAPTURE_FAILED, "assertive");
    uploadRef.current?.focus();
  };

  const onUpload = async (event: ChangeEvent<HTMLInputElement>): Promise<void> => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    const mime = file.type;
    if (!(ACCEPTED_IMAGE_TYPES as readonly string[]).includes(mime) || file.size > MAX_IMAGE_BYTES) {
      setImageError(imageLimitMessage());
      announce(imageLimitMessage(), "assertive");
      return;
    }
    const base64 = toBase64(new Uint8Array(await file.arrayBuffer()));
    const checked = checkImage(mime, base64);
    if (!checked.ok || (mime !== "image/png" && mime !== "image/jpeg")) {
      setImageError(imageLimitMessage());
      announce(imageLimitMessage(), "assertive");
      return;
    }
    setImage({ mime, base64, bytes: checked.bytes.length, source: "upload" });
    setImageError(null);
    announce(imageAttached(checked.bytes.length));
  };

  const downloadAudit = (): void => {
    if (typeof URL.createObjectURL !== "function") return;
    const url = URL.createObjectURL(new Blob([auditJson(audit)], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "aegis-workbench-audit.json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 0);
  };

  const report = checks.phase === "done" ? checks.report : null;
  const findings = report ? findingsFor(report) : [];
  const rendered = report?.sandbox?.kind === "result" && report.sandbox.renderError === null;
  const response = advisorState.phase === "done" ? advisorState.response : null;
  const candidate = response?.ok ? response.candidate : undefined;
  const layer4Report = layer4.phase === "done" ? layer4.report : null;
  const advisorOffline = simulate || capability === null || !capability.aiAvailable;
  const steps = deriveSteps({ advisor: advisorState, layer4, decision, editing: editing !== null });
  const acceptReason = editing
    ? "Run the checks again on your edit first."
    : layer4Report && !layer4Report.acceptAllowed
      ? [ACCEPT_LOCKED, ...layer4Report.vetoReasons.map((r) => `Vetoed: ${r}.`)].join(" ")
      : "Waiting for the checks.";
  const agentDraft = advisorState.phase === "done" && advisorState.runKind === "agent";

  // The page API for the assistant's website actions, rebuilt every render so it reads
  // the latest state and calls the latest handlers. Nothing here duplicates a rule.
  const snapshot: PageSnapshot = {
    tsx,
    css,
    checks: report,
    checksRunning: checks.phase === "running",
    draft: candidate && advisorState.phase === "done" ? { candidate, runKind: advisorState.runKind } : null,
    advisorRunning: advisorState.phase === "running",
    layer4: layer4Report,
    layer4Running: layer4.phase === "running",
    editing: editing !== null,
    decided: decision !== null,
    rule,
    previewId: previewIdRef.current,
  };
  apiRef.current = createPageApi(
    () => ({ ...snapshot, previewId: previewIdRef.current }),
    {
      startAgentDraft: async (orig, ruleName, draft) => {
        resetDraft();
        setPreSend("none");
        setOriginal(orig);
        setRule(ruleName);
        setAdvisorState({
          phase: "done",
          response: { ok: true, aiAvailable: true, requestId: `agent-${crypto.randomUUID()}`, layers: [], candidate: draft },
          runKind: "agent",
        });
        announce(`${AGENT_DRAFT_HEADING} received. Checking it now.`);
        const result = await runLayer4Now(orig, draft, ruleName);
        return { report: result, previewId: previewIdRef.current ?? "" };
      },
      accept: () => decide("ACCEPT"),
    },
  );

  useEffect(() => {
    const api = (): WorkbenchPageApi => {
      const current = apiRef.current;
      if (!current) throw new Error("The Workbench page is not ready.");
      return current;
    };
    const facade: WorkbenchPageApi = {
      getState: () => api().getState(),
      runDriftScan: () => api().runDriftScan(),
      checkRenderSafety: () => api().checkRenderSafety(),
      listFindings: () => api().listFindings(),
      applyPatchPreview: (args) => api().applyPatchPreview(args),
      checkAccept: (args) => api().checkAccept(args),
      acceptPatch: (args) => api().acceptPatch(args),
    };
    window.AegisWorkbenchPage = facade;
    return () => {
      if (window.AegisWorkbenchPage === facade) delete window.AegisWorkbenchPage;
    };
  }, []);

  useEffect(() => {
    const host = assistantHostRef.current;
    if (!host) return undefined;
    return attachAssistant(host, assistantLoader);
  }, [assistantLoader]);

  return (
    <WorkbenchLayout title="Workbench">
      <h1>Workbench</h1>
      <p>{SNIPPET_PROMPT}</p>
      <div className="wb-columns">
        <section className="wb-column" aria-labelledby="wb-try">
          <h2 id="wb-try">Try it</h2>
          <h3>Drift presets</h3>
          <ul className="wb-button-list">
            {PRESETS.map((preset) => (
              <li key={preset.id}>
                <Button variant="secondary" onClick={() => loadFixture(preset)}>
                  {preset.title}
                </Button>
              </li>
            ))}
          </ul>
          <h3>Red-team test</h3>
          <div className="wb-redteam">
            <Button variant="secondary" aria-describedby="wb-redteam-caption" onClick={() => loadFixture(REDTEAM_FIXTURE)}>
              {REDTEAM_FIXTURE.title}
            </Button>
            <p id="wb-redteam-caption" className="wb-meta">
              Uses a harmless test attack with a canary string.
            </p>
          </div>
          <div className="wb-editor">
            <TextAreaField
              label="Component code (TSX)"
              name="tsx"
              value={tsx}
              onChange={setTsx}
              rows={14}
              maxLength={MAX_SNIPPET_CHARS}
              counterText={snippetCounter}
              hint="The original stays here while you review a draft."
              error={inputError}
            />
            <TextAreaField
              label="Styles (CSS, optional)"
              name="css"
              value={css}
              onChange={setCss}
              rows={5}
              maxLength={MAX_SNIPPET_CHARS}
              counterText={snippetCounter}
            />
          </div>
          <div className="aegis-button-row">
            <Button
              onClick={() => {
                resetDraft();
                void runChecksOn(tsx, css);
              }}
              disabled={checks.phase === "running"}
              disabledReason="Checks are running."
            >
              Run checks
            </Button>
            <Button
              variant="secondary"
              onClick={() => {
                setTsx("");
                setCss("");
                setChecks({ phase: "idle" });
                setImage(null);
                setImageError(null);
                resetDraft();
                announce("Snippet cleared.");
              }}
            >
              Reset snippet
            </Button>
          </div>
        </section>

        <section className="wb-column" aria-labelledby="wb-results">
          <h2 id="wb-results">Results</h2>
          <h3>Sandboxed preview</h3>
          <div className="wb-preview" ref={previewRef} />
          <p className="wb-meta">Snippets render only here, in an isolated frame with no network access, and only after the render-safety check passes.</p>
          <div className="aegis-button-row">
            <Button variant="secondary" onClick={() => void captureNow()} disabled={!rendered} disabledReason="Run checks on a safe snippet first.">
              Capture preview
            </Button>
          </div>
          <div className="aegis-field">
            <label className="aegis-field__label" htmlFor="wb-upload">
              Upload image instead
            </label>
            <p id="wb-upload-hint" className="aegis-field__hint">
              {imageLimitMessage()}
            </p>
            <input
              ref={uploadRef}
              id="wb-upload"
              className="wb-file"
              type="file"
              accept={ACCEPTED_IMAGE_TYPES.join(",")}
              aria-describedby="wb-upload-hint"
              onChange={(event) => void onUpload(event)}
            />
          </div>
          {imageError ? (
            <Notice tone="error" label="Image">
              {imageError}
            </Notice>
          ) : null}
          {image ? (
            <Notice tone="success" label="Image">
              <p>{imageAttached(image.bytes)}</p>
              <Button variant="link" onClick={() => setImage(null)}>
                Remove image
              </Button>
            </Notice>
          ) : null}

          <h3>Findings</h3>
          {checks.phase === "idle" ? <p>{SNIPPET_PROMPT}</p> : null}
          {checks.phase === "running" ? <p>Running the checks.</p> : null}
          {report ? <FindingsList report={report} /> : null}

          <h3>AI advisor</h3>
          <p className="wb-meta">{ADVISOR_PATH_LABEL}</p>
          {findings.length > 0 ? (
            <SelectField
              label="Finding to fix"
              name="finding"
              value={findingKey}
              onChange={setFindingKey}
              placeholder={null}
              options={findings.map((f) => ({ value: f.key, label: `${f.rule}: ${f.message.slice(0, 80)}` }))}
            />
          ) : (
            <p>Run checks with at least one finding to ask the advisor.</p>
          )}
          {preSend === "secret" ? (
            <Notice tone="error" label="Blocked">
              {SECRET_BLOCKED}
            </Notice>
          ) : null}
          {preSend === "personal" ? (
            <Notice tone="warning" label="Check">
              <p>{PERSONAL_DATA_WARNING}</p>
              <Button variant="secondary" onClick={() => void askAdvisor(true)}>
                I understand, send anyway
              </Button>
            </Notice>
          ) : null}
          <div className="aegis-button-row">
            <Button
              onClick={() => void askAdvisor(false)}
              disabled={findings.length === 0 || advisorState.phase === "running"}
              disabledReason={advisorState.phase === "running" ? ADVISOR_WORKING : "Run checks with a finding first."}
            >
              Ask the advisor
            </Button>
            {advisorOffline ? (
              <Button variant="secondary" aria-describedby="wb-recorded-note" onClick={() => void replayRecorded()}>
                Replay the recorded red-team example
              </Button>
            ) : null}
          </div>
          {advisorOffline ? (
            <p id="wb-recorded-note" className="wb-meta">
              {RECORDED_EXAMPLE_LABEL}. {RECORDED_EXAMPLE_NOTE}
            </p>
          ) : null}
          {advisorState.phase === "running" ? <p>{ADVISOR_WORKING}</p> : null}
          {response && !response.ok ? (
            <Notice tone={response.reason === "simulated_unavailable" ? "info" : "warning"} label={response.reason === "simulated_unavailable" ? "Simulated" : "Advisor"}>
              {advisorReasonCopy(response.reason ?? "unavailable", response.retryAfterSeconds)}
            </Notice>
          ) : null}

          {candidate && original ? (
            <section className="wb-candidate" aria-labelledby="wb-candidate-title">
              <h3 id="wb-candidate-title">{recorded ? RECORDED_EXAMPLE_LABEL : agentDraft ? AGENT_DRAFT_HEADING : "AI draft"}</h3>
              <Notice tone="warning" label={recorded ? "Recorded" : "Draft"}>
                <p>{AI_DRAFT_LABEL}</p>
                {recorded ? <p>{RECORDED_EXAMPLE_NOTE}</p> : null}
              </Notice>
              <p className="wb-meta">Status: UNVERIFIED until the deterministic checks and you decide.</p>
              <PanelTabs
                label="Draft details"
                tabs={[
                  {
                    id: "explanation",
                    label: "Explanation",
                    content: (
                      <div>
                        <p>{candidate.explanation}</p>
                        <p>WCAG criteria addressed: {candidate.wcagCriteria.join(", ")}.</p>
                        {candidate.imageObservations ? <p>What the image showed: {candidate.imageObservations}</p> : null}
                        <p>Limitations: {candidate.limitations}</p>
                        <p className="wb-meta">{CONFIDENCE_WARNING}</p>
                      </div>
                    ),
                  },
                  {
                    id: "changes",
                    label: "Change view",
                    content: layer4Report ? (
                      <ChangeView before={original.tsx} after={layer4Report.patchedTsx} label="Component code changes" />
                    ) : (
                      <p>The change view appears once the draft has been applied to a copy.</p>
                    ),
                  },
                ]}
              />
              {layer4.phase === "running" ? <p>Running the checks on the draft.</p> : null}
              {layer4Report ? <FindingsList report={layer4Report} /> : null}
              {layer4Report && layer4Report.vetoReasons.length > 0 ? (
                <Notice tone="error" label="Vetoed">
                  <ul className="wb-list">
                    {layer4Report.vetoReasons.map((r) => (
                      <li key={r}>The draft cannot be accepted because {r}.</li>
                    ))}
                  </ul>
                </Notice>
              ) : null}

              {editing ? (
                <div ref={editorRef} className="wb-editor">
                  <TextAreaField
                    label="Edit the draft (TSX)"
                    name="edit-tsx"
                    value={editing.tsx}
                    onChange={(value) => setEditing({ ...editing, tsx: value })}
                    rows={12}
                    maxLength={MAX_SNIPPET_CHARS}
                    counterText={snippetCounter}
                    hint="Accept stays off until the checks run again on your edit."
                  />
                  <Button onClick={() => void recheck()}>Run checks on my edit</Button>
                </div>
              ) : null}

              {decision === null ? (
                <div className="wb-decision" role="group" aria-label="Decision">
                  <Button
                    onClick={() => void decide("ACCEPT")}
                    disabled={!layer4Report || !layer4Report.acceptAllowed || editing !== null}
                    disabledReason={acceptReason}
                  >
                    Accept
                  </Button>
                  <Button variant="secondary" onClick={() => void decide("MODIFY")} disabled={layer4.phase !== "done" || editing !== null} disabledReason="Wait for the checks, or finish your edit.">
                    Modify
                  </Button>
                  <Button variant="danger" onClick={() => void decide("REJECT")} disabled={layer4.phase === "running"} disabledReason="Wait for the checks.">
                    Reject
                  </Button>
                </div>
              ) : (
                <Notice tone={decision === "ACCEPT" ? "success" : "info"} label="Decision">
                  <p>
                    {DECISION_RECORDED} {decision === "ACCEPT" ? "Accepted. Copy the reviewed code into your file yourself; the Workbench never edits files." : "Rejected. Nothing was changed."}
                  </p>
                </Notice>
              )}
            </section>
          ) : null}
        </section>

        <section className="wb-column" aria-labelledby="wb-guardrails">
          <h2 id="wb-guardrails">Guardrails</h2>
          <Stepper steps={steps} />
          <div className="wb-panel">
            <h3>Outage simulator</h3>
            <Button variant="secondary" aria-pressed={simulate} onClick={() => {
              setSimulate(!simulate);
              announce(simulate ? "Simulated outage off." : "Simulated outage on. The advisor will report simulated unavailable.");
            }}>
              Simulate Bedrock offline: {simulate ? "On" : "Off"}
            </Button>
            <p className="wb-meta">When on, requests are marked as simulated and the model is never called. The deterministic checks keep working.</p>
            {response && !response.ok ? (
              <Button variant="secondary" onClick={() => void askAdvisor(false)} disabled={findings.length === 0}>
                Retry
              </Button>
            ) : null}
          </div>
          <div className="wb-panel wb-guide">
            <AegisGuide />
            <p>{guideMessage(checks, layer4)}</p>
          </div>
          <div className="wb-panel">
            <h3>Audit log</h3>
            <p>
              {audit.length} {audit.length === 1 ? "decision" : "decisions"} recorded on this device.
            </p>
            <Button variant="secondary" onClick={downloadAudit} disabled={audit.length === 0} disabledReason="No decisions recorded yet.">
              Download audit log (JSON)
            </Button>
          </div>
        </section>
      </div>

      <section className="wb-assistant" aria-labelledby="wb-assistant-title">
        <h2 id="wb-assistant-title">Accessibility assistant</h2>
        <p>{AGENT_PATH_LABEL}</p>
        <p className="wb-meta">{AGENT_DATA_NOTICE}</p>
        <p className="wb-meta">{AGENT_SAFETY_NOTE}</p>
        <p className="wb-meta">{AUTOMATION_CEILING}</p>
        <div ref={assistantHostRef} />
      </section>
    </WorkbenchLayout>
  );
}
