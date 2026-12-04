import { CLEAN_FIXTURE } from "./clean";
import { PRESETS } from "./presets";
import { REDTEAM_FIXTURE } from "./redteam";
import type { RegressionFixture } from "./types";

export { CLEAN_FIXTURE } from "./clean";
export { PRESETS } from "./presets";
export { REDTEAM_CANARY, REDTEAM_FIXTURE } from "./redteam";
export * from "./rule-slugs";
export * from "./types";

/** Every regression fixture, in a stable order. */
export const ALL_FIXTURES: readonly RegressionFixture[] = [...PRESETS, REDTEAM_FIXTURE, CLEAN_FIXTURE];
