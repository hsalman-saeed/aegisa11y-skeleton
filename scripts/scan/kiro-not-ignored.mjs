// Fails unless the root .kiro folder exists and git does not ignore it.
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, statSync } from "node:fs";
import { report } from "./lib.mjs";

const hits = [];
if (!existsSync(".kiro") || !statSync(".kiro").isDirectory()) {
  hits.push({ path: ".kiro", lineNumber: 0, category: "kiro folder missing at repository root" });
} else {
  for (const target of [".kiro", ".kiro/steering/product.md"]) {
    // git check-ignore exits 0 when the path IS ignored, 1 when it is not.
    const result = spawnSync("git", ["check-ignore", "-q", target], { encoding: "utf8" });
    if (result.status === 0) hits.push({ path: target, lineNumber: 0, category: "kiro path is ignored by git" });
    if (result.status !== 0 && result.status !== 1) {
      hits.push({ path: target, lineNumber: 0, category: "git check-ignore could not run" });
    }
  }
}
if (existsSync(".gitignore")) {
  readFileSync(".gitignore", "utf8")
    .split(/\r?\n/)
    .forEach((text, index) => {
      if (/^[^#]*\.kiro/.test(text)) hits.push({ path: ".gitignore", lineNumber: index + 1, category: "kiro pattern in ignore file" });
    });
}
process.exitCode = report("kiro not ignored", hits);
