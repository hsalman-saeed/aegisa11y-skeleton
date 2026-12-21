/// <reference types="node" />
import { spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import catchLog from "./catch-log.json";
import { isRealCatch, type CatchLogEntry } from "../pages/ArchitecturePage";

describe("Verified Engineering Catch Log", () => {
  const entries = catchLog as CatchLogEntry[];

  it("has only well-formed entries", () => {
    expect(entries.length).toBeGreaterThan(0);
    for (const entry of entries) expect(isRealCatch(entry)).toBe(true);
  });

  it("links every entry to a commit that exists in this repository", () => {
    for (const entry of entries) {
      const sha = entry.commitUrl.split("/").pop() ?? "";
      const check = spawnSync("git", ["cat-file", "-e", `${sha}^{commit}`], { encoding: "utf8" });
      expect(check.status, `commit ${sha} must exist`).toBe(0);
    }
  });
});
