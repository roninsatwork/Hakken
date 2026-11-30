# The notice's look

**Agreed:** 24 November 2026. Anthony said of the two notices on Visibility's Your pages: "i dont like the background colour of these, lets draw some variations on a canvas and make this a standard component that we can use everywhere". He was shown six numbered looks and answered "3".

**Canvas:** "Six looks for the notice", https://claude.ai/artifact/XMPiwbX8SD5WjxafSDZk2a

## The look

Look 3 is a thin grey outline with no fill. It is the same box for a note and a warning. Only the icon takes the warning colour.

- The box is `rounded-[12px] border border-border-dim p-4`, with no `bg-` class.
- A note has the "i" icon in `text-muted`. A warning has the triangle in `text-warning`.
- The words, their size and the button on the right are as they were.

## What is here

- `six-looks.png` is all six looks, 0 to 5, as he saw them.
- `Look3.dc.html` is the board he picked. `Today.dc.html` is the look before.
- `board.tsx.txt` is the source that drew the boards from the app's own parts.

## How it is held

- `src/ui/components/screens/Notice.tsx` is the one shared part. Every screen's notice is this part.
- `src/ui/components/screens/Notice.test.tsx` fails if either tone gets a fill or a coloured outline.
- `npm run check:screen-kit` fails a screen that draws this box by hand.

## Not changed

The sample line "The sitemap lists more pages than are read for this website. The first 5,000 were read…" is two sentences on the boards. In the app it is still one sentence joined by a colon (`sites.yourPages.notices.cut`). Only the look was agreed.
