---
inclusion: always
---

# Accessibility rules

Target: WCAG 2.2 Level AA for both portals, the Workbench and the developer layer. This is a design target, never a claim.

- Every form control has a visible label bound to it. Hints and errors are linked with `aria-describedby`.
- A failed submit shows an error summary at the top, moves focus to it, and links each error to its field.
- Text contrast at least 4.5:1 (3:1 for large text). Focus indicators and control borders at least 3:1. Ratios are computed exactly and never rounded up.
- Focus ring: 3 px solid, 2 px offset, theme focus colour. A focused element is never fully hidden by sticky headers, banners or drawers.
- Never remove focus outlines. Never use colour literals in apps; use theme tokens.
- Information is never conveyed by colour alone: use text and shape too.
- Every page has a skip link as the first focusable element, landmarks and a unique title.
- All functions work by keyboard. Dialogs trap focus, close on Escape and return focus to their trigger.
- Targets are at least 24 by 24 CSS pixels. No function needs dragging.
- Status changes use live regions. Respect `prefers-reduced-motion` and the in-app reduce-motion switch. Nothing flashes more than three times a second.
- Layouts work at 320 CSS pixels wide and at 200 percent text size.
- Decorative images and the Workbench ghost guide use `aria-hidden="true"`.
