import {
  ADVISOR_PATH_LABEL,
  AGENT_DATA_NOTICE,
  AGENT_PATH_LABEL,
  AGENT_SAFETY_NOTE,
  AI_NOTICE,
  AUTOMATION_CEILING,
  NOT_LEGAL_ADVICE,
  NOVA_CREDIT,
  SYNTHETIC_DATA_BANNER,
  UNRESTRICTED_FEATURES_NOTE,
} from "@aegis/a11y-core";
import { WorkbenchLayout } from "../layout/WorkbenchLayout";

export function AboutPage() {
  return (
    <WorkbenchLayout title="About">
      <h1>About this Workbench</h1>
      <p>
        The Workbench is a developer tool, not an application. It runs the same drift checks as the command line, hosts the guarded AI fix advisor, and
        offers a bring-your-own-key accessibility assistant.
      </p>
      <h2>What automated checks can and cannot do</h2>
      <p>{AUTOMATION_CEILING}</p>
      <p>{NOT_LEGAL_ADVICE}</p>
      <h2>Data</h2>
      <p>{SYNTHETIC_DATA_BANNER}</p>
      <p>The audit log, checklist and settings are stored only in this browser. "Clear my data" removes them.</p>
      <p>
        The accessibility assistant saves your AI provider setup and key in this browser too. Delete them in the assistant's AI model settings, then
        close the tab.
      </p>
      <h2>AI advisor</h2>
      <p>{AI_NOTICE}</p>
      <p>
        Every draft starts unverified. Accept is enabled only after the drift checks, the render-safety check and the sandboxed axe-core and property
        checks pass, and only if the draft has no canary marker, outside address or script. Simulated outages and recorded examples are always labelled.
      </p>
      <h2>Two ways to get an AI draft</h2>
      <ul className="wb-list">
        <li>{ADVISOR_PATH_LABEL}</li>
        <li>{AGENT_PATH_LABEL}</li>
      </ul>
      <p>{AGENT_DATA_NOTICE}</p>
      <p>{AGENT_SAFETY_NOTE}</p>
      <p>
        Other agent websites can call one read of this Workbench, an HTML snippet check with axe-core. It checks only the text they send, fetches
        nothing and reads none of your Workbench data.
      </p>
      <h2>Access</h2>
      <p>{UNRESTRICTED_FEATURES_NOTE} No login is needed anywhere.</p>
      <h2>Credits and licence</h2>
      <ul className="wb-list">
        <li>{NOVA_CREDIT}</li>
        <li>Released under the MIT licence. axe-core is used unmodified under the Mozilla Public License 2.0.</li>
        <li>
          The accessibility assistant runs on an unmodified open-source browser runtime for agent networks, under the Apache License 2.0. The
          repository's third-party notices give its source and version.
        </li>
        <li>The Aegis Guide figure is an original drawing made for this project.</li>
      </ul>
    </WorkbenchLayout>
  );
}
