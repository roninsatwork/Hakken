# ConfirmationModal

A pop-up, only for a yes or a no.

- 440px wide on `bg-sidebar`, square, with a `line-control` edge and `shadow-popup` under it.
- Its question is the title (Inter 600, 16px), such as "Stop tracking pixelfield.co.uk?". One plain line under it says what happens.
- The buttons sit on the right under a line: the safe choice first as a second button, then the action. A removal is a danger button, which is what you get unless you ask. A yes that removes nothing, such as swapping an AI model, is the page's main button (`confirmVariant="brand"`, 19 December 2026).
- A form is its own page, never a pop-up.
- Never use the browser's own `alert` or `confirm`.

It's `ConfirmationModal` in `src/ui/components/screens/ConfirmationModal.tsx`, on `HakkenModal`. Drawn on Way 4 of the canvas. Built in the new look on 17 December 2026.
