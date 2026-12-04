import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { DESCRIPTION_MAX_CHARS, LOCATION_MAX_CHARS, createIdGenerator } from "@aegis/a11y-core";
import { CATEGORIES, NEIGHBOURHOODS, SEVERITIES } from "../fixtures/civic-fixtures";
import {
  INITIAL_REPORT,
  allComplete,
  isConsistent,
  reportReducer,
  type ReportEvent,
  type ReportPhase,
  type ReportState,
} from "./report-machine";
import { EMPTY_ANSWERS } from "./validation";

const RANK: Record<ReportPhase, number> = { Draft: 0, TypeSelected: 1, DetailsEntered: 2, Reviewing: 3, Submitted: 4 };

const validType = fc.constantFrom(...CATEGORIES).map((c) => ({ requestType: c.requestType, categoryId: c.id }));
const anyType = fc.oneof(
  validType,
  fc.record({ requestType: fc.constantFrom("issue" as const, "permit" as const, "" as const), categoryId: fc.oneof(fc.constantFrom(...CATEGORIES.map((c) => c.id)), fc.string()) }),
);

const validLocation = fc.record({
  location: fc.string({ minLength: 1, maxLength: LOCATION_MAX_CHARS }).filter((s) => s.trim().length > 0),
  neighbourhoodId: fc.constantFrom(...NEIGHBOURHOODS.map((n) => n.id)),
  severity: fc.constantFrom(...SEVERITIES.map((s) => s.id)),
  noticedDate: fc.constantFrom("", "2026-12-01"),
  noticedTime: fc.constant(""),
});
const anyLocation = fc.oneof(
  validLocation,
  fc.record({
    location: fc.string({ maxLength: LOCATION_MAX_CHARS + 5 }),
    neighbourhoodId: fc.oneof(fc.constantFrom(...NEIGHBOURHOODS.map((n) => n.id)), fc.string()),
    severity: fc.constantFrom("low" as const, "urgent-hazard" as const, "" as const),
    noticedDate: fc.constantFrom("", "2026-12-01", "yesterday"),
    noticedTime: fc.constantFrom("", "09:30", "soon"),
  }),
);

const validDetails = fc.record({
  description: fc.string({ minLength: 1, maxLength: 60 }).filter((s) => s.trim().length > 0),
  email: fc.constantFrom("", "sam@example.com"),
});
const anyDetails = fc.oneof(
  validDetails,
  fc.record({
    description: fc.oneof(fc.string({ maxLength: 10 }), fc.constant("x".repeat(DESCRIPTION_MAX_CHARS + 1))),
    email: fc.constantFrom("", "not-an-email", "sam@example.com"),
  }),
);

const ids = createIdGenerator("civic", { seed: 7 });
const trackingId = fc.oneof(
  fc.constant(null).map(() => ids.next()),
  fc.constantFrom("DEMO-CLN-AAAA", "DEMO-CIV-ILOU", "CIV-1234", ""),
);

const event: fc.Arbitrary<ReportEvent> = fc.oneof(
  { weight: 4, arbitrary: anyType.map((answers) => ({ type: "SAVE_TYPE" as const, answers })) },
  { weight: 4, arbitrary: anyLocation.map((answers) => ({ type: "SAVE_LOCATION" as const, answers })) },
  { weight: 4, arbitrary: anyDetails.map((answers) => ({ type: "SAVE_DETAILS" as const, answers })) },
  { weight: 2, arbitrary: fc.constantFrom(1, 2, 3, 4).map((step) => ({ type: "GO_TO_STEP" as const, step: step as 1 | 2 | 3 | 4 })) },
  { weight: 2, arbitrary: fc.constant({ type: "REVIEW" as const }) },
  { weight: 3, arbitrary: trackingId.map((id) => ({ type: "SUBMIT" as const, trackingId: id })) },
  { weight: 1, arbitrary: fc.constant({ type: "RESET" as const }) },
);

const run = (events: readonly ReportEvent[]): { states: ReportState[] } => {
  const states: ReportState[] = [INITIAL_REPORT];
  let state = INITIAL_REPORT;
  for (const e of events) {
    state = reportReducer(state, e);
    states.push(state);
  }
  return { states };
};

const RUNS = { numRuns: 300 };

describe("civic report machine", () => {
  it("walks the happy path through every phase in order", () => {
    let s = INITIAL_REPORT;
    const seen: ReportPhase[] = [s.phase];
    s = reportReducer(s, { type: "SAVE_TYPE", answers: { requestType: "issue", categoryId: "pothole" } });
    seen.push(s.phase);
    s = reportReducer(s, {
      type: "SAVE_LOCATION",
      answers: { location: "Corner of Elm Road", neighbourhoodId: "brookfield", severity: "high", noticedDate: "", noticedTime: "" },
    });
    s = reportReducer(s, { type: "SAVE_DETAILS", answers: { description: "Deep hole", email: "" } });
    seen.push(s.phase);
    s = reportReducer(s, { type: "REVIEW" });
    seen.push(s.phase);
    s = reportReducer(s, { type: "SUBMIT", trackingId: "DEMO-CIV-4F7Z" });
    seen.push(s.phase);
    expect(seen).toEqual(["Draft", "TypeSelected", "DetailsEntered", "Reviewing", "Submitted"]);
    expect(s.trackingId).toBe("DEMO-CIV-4F7Z");
  });

  it("every reachable state is consistent, and has a tracking ID only when submitted", () => {
    fc.assert(
      fc.property(fc.array(event, { maxLength: 30 }), (events) => {
        for (const s of run(events).states) {
          expect(isConsistent(s)).toBe(true);
          expect(s.trackingId !== null).toBe(s.phase === "Submitted");
        }
      }),
      RUNS,
    );
  });

  it("phases move forward one at a time and only RESET goes back", () => {
    fc.assert(
      fc.property(fc.array(event, { maxLength: 30 }), (events) => {
        const { states } = run(events);
        events.forEach((e, i) => {
          const before = states[i] as ReportState;
          const after = states[i + 1] as ReportState;
          if (e.type === "RESET") {
            expect(after).toBe(INITIAL_REPORT);
            return;
          }
          const delta = RANK[after.phase] - RANK[before.phase];
          expect(delta).toBeGreaterThanOrEqual(0);
          expect(delta).toBeLessThanOrEqual(1);
        });
      }),
      RUNS,
    );
  });

  it("only a valid SUBMIT from Reviewing produces Submitted", () => {
    fc.assert(
      fc.property(fc.array(event, { maxLength: 30 }), (events) => {
        const { states } = run(events);
        events.forEach((e, i) => {
          const before = states[i] as ReportState;
          const after = states[i + 1] as ReportState;
          if (after.phase === "Submitted" && before.phase !== "Submitted") {
            expect(e.type).toBe("SUBMIT");
            expect(before.phase).toBe("Reviewing");
            expect(allComplete(after.answers)).toBe(true);
            expect(after.trackingId?.startsWith("DEMO-CIV-")).toBe(true);
          }
        });
      }),
      RUNS,
    );
  });

  it("a submitted report ignores every event except RESET", () => {
    fc.assert(
      fc.property(event, (e) => {
        const submitted: ReportState = {
          phase: "Submitted",
          step: 4,
          answers: { ...EMPTY_ANSWERS, requestType: "issue", categoryId: "pothole", location: "x", neighbourhoodId: "brookfield", severity: "low", description: "y" },
          trackingId: "DEMO-CIV-4F7K",
        };
        const next = reportReducer(submitted, e);
        if (e.type === "RESET") expect(next).toBe(INITIAL_REPORT);
        else expect(next).toBe(submitted);
      }),
      RUNS,
    );
  });

  it("invalid answers never change the state", () => {
    fc.assert(
      fc.property(fc.array(event, { maxLength: 15 }), (events) => {
        const { states } = run(events);
        const last = states.at(-1) as ReportState;
        const bad = reportReducer(last, { type: "SAVE_DETAILS", answers: { description: "   ", email: "" } });
        expect(bad).toBe(last);
        const badType = reportReducer(last, { type: "SAVE_TYPE", answers: { requestType: "permit", categoryId: "pothole" } });
        expect(badType).toBe(last);
      }),
      RUNS,
    );
  });

  it("restores only consistent, unsubmitted drafts", () => {
    fc.assert(
      fc.property(fc.array(event, { maxLength: 20 }), fc.constantFrom(1, 2, 3, 4), (events, step) => {
        const { states } = run(events);
        const candidate = states.at(-1) as ReportState;
        const tampered = { ...candidate, step: step as 1 | 2 | 3 | 4 };
        const restored = reportReducer(INITIAL_REPORT, { type: "RESTORE", state: tampered });
        if (restored !== INITIAL_REPORT) {
          expect(isConsistent(restored)).toBe(true);
          expect(restored.phase).not.toBe("Submitted");
        }
      }),
      RUNS,
    );
  });

  it("rejects malformed restore payloads", () => {
    const junk = [null, 42, "draft", { phase: "Nope" }, { ...INITIAL_REPORT, answers: null }, { ...INITIAL_REPORT, trackingId: "DEMO-CIV-4F7K" }];
    for (const value of junk) {
      expect(reportReducer(INITIAL_REPORT, { type: "RESTORE", state: value as unknown as ReportState })).toBe(INITIAL_REPORT);
    }
  });
});
