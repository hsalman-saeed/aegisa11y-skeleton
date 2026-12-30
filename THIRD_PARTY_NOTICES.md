# Third-party notices

This project is released under the MIT licence (see `LICENSE`). It includes the third-party code below, used unmodified.

## Agent network browser runtime

| | |
|---|---|
| Location in this repository | `tools/a11y-workbench/public/runtime/` (39 files) |
| Source | https://github.com/cognizant-ai-labs/agentic-web, folder `skills/agentify-website/runtime/` |
| Commit | `a5efcf59148eebb7f37a97874532f9f6d03637df` (short `a5efcf5`, 2026-12-26) |
| Licence | Apache License 2.0, full text in `tools/a11y-workbench/public/runtime/LICENSE.txt` |
| Upstream origin | The folder is itself a modified copy of the nsdeploy browser runtime (Apache License 2.0). Its own `README.md` lists those upstream edits. |
| Changes made here | None. Each file is byte-identical to the upstream Git blob at the commit above. `scripts/scan/vendor-integrity.mjs` checks every file against the SHA-256 values in `scripts/vendor/runtime-hashes.json`, and `.gitattributes` stops line-ending conversion. |

Code written for this project around the runtime, such as the Workbench actions, the mount script and the snippet audit, is MIT-licensed and lives outside that folder.

The agent network files in `tools/a11y-workbench/public/` (`agent-manifest.json`, `workbench_assistant.network.json`, `agent-mcp.json`, `links.json`, `.well-known/` and `bridge/`) were generated with that project's network build script from this project's own network source, `tools/a11y-workbench/agent/workbench_assistant.hocon`. `bridge/action-bridge.html` is that project's bridge page, copied by the build script without changes (Apache License 2.0).

## Demo partner site

`demos/agentic-caller/` uses the same pinned runtime: its build script copies it from `tools/a11y-workbench/public/runtime/` after checking every file's hash, so the repository holds one copy. Its page, its `site.js`, its `site-actions.js` and its network source `library_desk.hocon` are adapted from that project's agentify-website skill templates (`standalone-index.html`, `assistant-section.html`, `site.js`, `site-actions.js` and `network.hocon`, at the commit above, Apache License 2.0). The network's grounding, partner and presentation rules are kept from `network.hocon` as the skill asks. Its generated agent files and `bridge/action-bridge.html` were produced by the same network build script. The page footer credits the source.

## axe-core

`axe-core` is used unmodified as an npm dependency under the Mozilla Public License 2.0.
