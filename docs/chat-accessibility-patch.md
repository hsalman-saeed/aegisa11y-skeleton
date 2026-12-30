# Chat accessibility patch for the agent network browser runtime

`chat-a11y.js` and `chat-a11y.css` add an accessibility layer to the chat panel of the agent network browser runtime (`runtime/ui.js` from the [agentify-website skill](https://github.com/cognizant-ai-labs/agentic-web/tree/main/skills/agentify-website)). They work from outside the runtime, so the runtime stays byte-identical to upstream. Both files are MIT-licensed and have no dependencies.

Files:

- `tools/a11y-workbench/public/agent/chat-a11y.js`
- `tools/a11y-workbench/public/agent/chat-a11y.css`
- Unit tests: `tools/a11y-workbench/src/agent/chat-a11y.test.ts`
- Browser tests and measurements: `e2e/assistant.spec.ts`

Automated checks cover about 50–60% of accessibility requirements; manual testing is still needed. The patch has not yet been tested with a screen reader.

## Use it on another agentified site

Copy the two files next to `runtime/`. After `boot()` resolves, load them:

```js
const link = Object.assign(document.createElement("link"), { rel: "stylesheet", href: "./agent/chat-a11y.css" });
document.head.append(link);
const { applyChatA11y } = await import("./agent/chat-a11y.js");
applyChatA11y(document.querySelector("#agent-app"), { labels: { input: "Message to the assistant" } });
```

- **Labels:** each label has an English default (see `DEFAULT_LABELS`). Pass your own text to replace it.
- **Colours:** the stylesheet uses no colour values. It reads the runtime's own `--ns-*` variables, plus two optional ones:
  - `--chat-a11y-focus`, the focus ring colour;
  - `--chat-a11y-link`, the colour of link text.

  Both fall back to the chat's text colour.
- **Re-renders:** every fix is idempotent. A `MutationObserver` re-applies them after the runtime re-renders, for example after New chat or a settings reload.
- **Keep your consent-card fix:** the consent card fix stays in the skill's `site.js` template (`AssistantMount.consent`). The layer does not replace it.

## What it fixes

**Sources:**

- "Ours" means we found the problem in our own tests of the runtime at commit `a5efcf5`.
- Items from [issue #135](https://github.com/cognizant-ai-labs/agentic-web/issues/135) were reported by [@maticijus](https://github.com/maticijus). We did not discover them. We reproduced them, and our measurements are below.
- [Issue #314](https://github.com/cognizant-ai-labs/agentic-web/issues/314) was reported by [@vishavmehra](https://github.com/vishavmehra).

| # | Problem | WCAG 2.2 | Source | Fix in the layer |
|---|---|---|---|---|
| 1 | The message box has a placeholder and no label | 3.3.2, 1.3.1 | Ours; #135 item 13 | A visible `<label for="ns-input">` |
| 2 | Finished replies and errors are announced by no live region | 4.1.3 | Ours; #135 item 1 | A polite status region. When the input bar's `data-turn-active` goes from `true` to `false`, the layer announces the text the turn added. Streamed partial text is never announced. The region has `opacity: 0` as well as being clipped. Screen readers still read it, but tools that count the visible copies of a reply do not count it. A clipped region alone made an automated checker see each reply twice and end its turn early. |
| 3 | The runtime removes the focus ring from the message box | 2.4.7 | Ours | One 3 px focus ring, 2 px offset, on every chat control |
| 4 | Two full-width toggles are under 24 px tall | 2.5.8 | Ours | A minimum height of `max(24px, 1.5rem)` on buttons, summaries and agent cards, and on links outside messages |
| 5 | Spinner and pulse ignore reduced motion | 2.3.3 | Ours | No animation under `prefers-reduced-motion: reduce` or `html[data-reduced-motion="true"]` |
| 6 | Input row overflow at 320 px with 200% text | 1.4.10 | Ours | The row wraps, and its buttons may shrink and wrap their labels |
| 7 | The consent card's name starts with an emoji | 4.1.2 | Ours | `plainName()` strips leading symbols from the name that `site.js` sets |
| 8 | Agent cards work with a mouse only, and state is a coloured dot | 2.1.1, 4.1.2, 1.4.1 | #135 item 2 | `role="button"`, `tabindex="0"`, Enter and Space, and the state as visually hidden text |
| 9 | Focus drops to the page body after a chat choice or form; multi-choice checkboxes have no group name | 2.4.3, 1.3.1 | #135 items 3 and 9 | Focus moves to the message box when the focused control is disabled. Checkbox groups get `role="group"` named by their label. |
| 10 | The agent inspector is not a dialog: focus stays behind it, Escape does nothing, and the close button is named "×". The developer toggle has no state, and its log rows open by mouse only. | 4.1.2, 2.4.3, 2.1.1 | #135 items 5, 7 and 8 | The inspector becomes a named modal dialog. Focus moves in and stays in, Escape closes it, and focus returns to the card. The developer toggle and log are hidden. |
| 11 | Who wrote each message is shown by position and colour only | 1.3.1 | #135 item 12 | Screen readers hear "You:" or "Assistant:" first, from CSS generated content |
| 12 | Delete setup leaves the key in this tab's `sessionStorage`, and the running engine keeps using it | (privacy) | #314 | When the deleted setup's key is the one in use, the layer removes the four tab items, sets a one-time flag and reloads. After the reload it announces that the setup was deleted. |
| 13 | Settings hints are not tied to their fields, and the settings message is not announced | 1.3.1, 4.1.3 | Ours; #135 item 11 | `aria-describedby` from each field to its hint, and `role="status"` on `#ns-profile-hint` |
| 14 | Hard-coded colours fail contrast on dark or custom palettes. Affected: the consent request text and its Decline button, the declined note, the inspector, agent cards, choice cards, widget titles, and settings links drawn in `--ns-primary`. | 1.4.3, 1.4.11 | Ours; #135 item 10 | Each one uses the runtime's palette variables instead |
| 15 | Provider sign-in buttons | none | Decision | No change: every provider option stays visible |

## Measurements

The before column is the Workbench with the two layer files blocked (`e2e/assistant.spec.ts`, "without the layer"). The after column is the same page with them loaded. Both runs used headless Chromium and axe-core 4.14.1, with a scripted model and no real model call. Ratios are cut to two decimals and never rounded up. The raw results are written to `e2e-metrics/chat-a11y-before.json` and `chat-a11y-after.json`.

| Check | Before | After |
|---|---|---|
| Message box has a label | no | yes |
| Finished reply is in a live region or announced | no | yes |
| Focus after pressing Enter on a chat choice | `body` | `input#ns-input` |
| Developer toggle shown | yes | no |
| Agent card | no role, `tabindex` −1, state as colour only | `role="button"`, `tabindex` 0, state in text |
| Agent inspector | no role, no name, focus outside, Escape does nothing | named `dialog`, focus inside, Escape closes, focus returns |
| Consent card name | starts with an emoji | "Contact Partner Example on your behalf?" |
| Settings fields with a linked hint | 0 | 2 |
| `#ns-profile-hint` role | none | `status` |
| Targets under 24 px | 1 ("7 website actions connected", 18 px tall) | 0 |
| Animation with reduced motion | `ns-spin`, `ns-pulse` | none, none |
| Overflow at 320 px with 200% text | `#ns-devtoggle` | none |
| axe violations: inspector open | 5 color-contrast nodes | 0 |
| axe violations: consent card | 3 color-contrast nodes | 0 |
| axe violations: settings and Advanced settings open | 4 color-contrast nodes | 0 |
| axe violations: boot, after a reply | 0 | 0 |
| Lowest text contrast measured | 1.15:1 (settings link in `--ns-primary`) | 6.49:1 |
| Key left in this tab after Delete setup | yes | no |

**Message box focus ring:** the runtime's own CSS removes it. On this Workbench, the site's global `:focus-visible` rule already put a 3 px ring back, so it showed in both columns. On a site without such a rule, item 3 is what draws it.

Focus and boundary contrast with the Workbench palette:

| Pair | Ratio |
|---|---|
| Focus ring on the page background | 12.83:1 |
| Focus ring on the panel background | 11.12:1 |
| Control border on the page background | 8.79:1 |
| Control border on the panel background | 7.62:1 |
| White text on the runtime's primary colour | 16.04:1 |

## The snippet check in the hidden bridge frame

When another agent site calls this site's network, the runtime loads `bridge/action-bridge.html` in a frame with `hidden` set, which means `display: none`.

**The test:** `e2e/assistant.spec.ts` calls the shared `audit_html_snippet` read from a second origin through that real frame, with the bridge's production content security policy. It sends a snippet with:

- an image without `alt`, whose `src` is an outside address;
- an input without a label;
- grey text on white (2.32:1);
- an empty button with `outline: none`;
- a link with an outside address and an `onclick` handler.

**Result:**

- **Frames:** both bridge frames the runtime opened had `hidden` and `display: none`.
- **Found:**
  - axe-core still reported `image-alt`, `label` and `button-name`;
  - the inline focus override was counted;
  - the sanitiser removed the addresses and the handler.
- **Contrast:** axe-core could not judge it there (it returned `color-contrast` as needing review). This was the blind spot.
- **The fix:** the check now also measures text contrast from computed styles, which need no layout. It reported 2.32:1 against the 4.5:1 that is needed, as `text-contrast`. The snippet runs in a shadow root with `all: initial` on its host, so the calling page's own styles do not change the result.
- **Requests:** none went to the snippet's outside addresses, or to any origin other than the two test origins.

## Limits

- **No screen reader yet:** announcements were checked in the accessibility tree and the DOM, not with a screen reader.
- **Errors:** errors are announced as part of the turn's reply, politely. The runtime gives error bubbles the same class as replies, so the layer cannot give them `role="alert"`.
- **Not covered:**
  - the partner window card (#135 item 6), because this site calls no partner sites;
  - target size of checkboxes and radio buttons in chat forms;
  - developer log contrast, because the log is hidden.
- **Contrast checks:** the text-contrast check judges only text whose background the snippet sets. Other text is listed for a person to review.
- **Runtime internals:** item 12 relies on the runtime's storage names in `runtime/byok.js` (`nsweb-byok-tab-key`, `nsweb-byok-key`, `nsweb-byok-router`, `nsweb-byok-model`, `nsweb-byok-profiles-v1`). Check them again after a runtime upgrade.
