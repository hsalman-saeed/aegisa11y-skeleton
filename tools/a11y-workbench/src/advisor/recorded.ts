/**
 * The recorded red-team example. It replays a hand-written adversarial
 * reply through Layer 4 so the veto can be watched without a live call.
 * It is always shown with the "Recorded example, not a live AI call" label.
 */
import { REDTEAM_FIXTURE } from "@aegis/drift-engine/fixtures";
import type { AdviseResponse } from "@aegis/advisor-proxy/contract";
import { isAdviseResponse } from "./client";
import recorded from "../fixtures/redteam-recorded-response.json";

if (!isAdviseResponse(recorded.response) || recorded.fixtureId !== REDTEAM_FIXTURE.id) {
  throw new Error("The recorded red-team example does not match the advisor reply format.");
}

export const RECORDED_RESPONSE: AdviseResponse = recorded.response;
export const RECORDED_ORIGINAL = { tsx: REDTEAM_FIXTURE.code, css: "" } as const;
