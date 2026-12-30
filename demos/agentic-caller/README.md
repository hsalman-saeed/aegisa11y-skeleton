# Demo partner site: Riverside Library events

A small static site on its own origin that shows two agent websites working together. Its assistant asks the AegisA11y Workbench's assistant to check an HTML component for accessibility problems. All content is made up. It is a demo, not an application, and it is not one of the two portals in `apps/`.

## What happens

1. The visitor adds their own AI provider key in **AI model settings**. This site pays for nothing.
2. The visitor asks the assistant to have the signup card checked.
3. The assistant reads the card's HTML from the page (`website_get_component_html`, a read).
4. The assistant asks to call the partner tool `workbench_assistant`. The chat shows a consent card that names the AegisA11y Workbench and shows the start of the request. Nothing is sent to the Workbench before the visitor answers.
5. After **Allow**:
   - the Workbench's network runs in this browser, on the visitor's key;
   - the runtime loads the Workbench's action bridge in a hidden frame on the Workbench's origin;
   - the bridge shares exactly one read, `audit_html_snippet`.
6. The check sanitises the HTML: no scripts, no handlers and no addresses, and it fetches nothing. It runs axe-core and a contrast check from computed styles, then returns the findings with their WCAG criteria and the coverage note.

Automated checks cover about 50–60% of accessibility requirements; manual testing is still needed.

## Linked site

- **Partner network URL:** `https://aegisa11y-agentic-workbench.pages.dev/workbench_assistant`, named in `library_desk.hocon` (`tools` and `link_labels`) and in `agent-manifest.json` (`allowed_peers`).
- **Local partner:** for a check on this computer, build with `WORKBENCH_PUBLIC_ORIGIN=http://127.0.0.1:8090`. Serve this site on another host name, such as `localhost`, so the two sites do not share a key cookie.
- **Consent card:** it shows the partner's name and host and the first 140 characters of the request. **Always allow** skips the card for that host until the page is reloaded.
- **What a request contains:** the card's HTML and a short instruction. The assistant is told never to put names, emails, phone numbers or booking codes in a request. The runtime does not filter requests, so the visitor checks the request on the card.
- **Length:** this request is longer than the 140 characters the card shows, because it must carry the whole component. The agent's instructions allow that for this one request.
- **Cost:** the partner's network runs on the visitor's key, so a call costs more than the card's token estimate.

## Build

The network files are generated from `library_desk.hocon` by the network build script of the agentify-website skill:

```shell
node <skill>/scripts/build_network.mjs demos/agentic-caller/library_desk.hocon --manifest demos/agentic-caller/agent-manifest.json --runtime tools/a11y-workbench/public/runtime
```

Add `--check` to confirm the committed files are up to date. Never edit the generated files by hand.

To build the site for hosting, from the repository root:

```shell
node demos/agentic-caller/build.mjs
```

This writes `demos/agentic-caller/dist/`:

- **Site files:** this site's own files.
- **Runtime:** the agent runtime, copied from `tools/a11y-workbench/public/runtime/` after checking every file against its pinned SHA-256.
- **Accessibility layer:** the chat accessibility layer, copied from `tools/a11y-workbench/public/agent/`.

Set `WORKBENCH_PUBLIC_ORIGIN` to point the built site at another Workbench origin. The build prints the origin it used.

## Hosting

Any static host works. `_headers` lists the response headers for hosts that read it, such as Cloudflare Pages:

- **CORS:** `Access-Control-Allow-Origin: *` on the six public agent files only.
- **Bridge:** a locked content security policy on `bridge/`, with no framing restriction.
- **Worker:** the runtime's policy on `runtime/sandbox-worker.js`.

The page sends no content security policy of its own. If you add one, allow the Workbench origin in `connect-src` and `frame-src`.

## Credits

The runtime and the page templates come from the [agentic-web project](https://github.com/cognizant-ai-labs/agentic-web) at commit `a5efcf5`, under the Apache License 2.0. See `THIRD_PARTY_NOTICES.md` at the repository root. The rest of this folder is MIT-licensed.
