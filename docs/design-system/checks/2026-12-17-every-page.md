# The new look on every client page: check of 17 December 2026

Checked in Anthony's Chrome, signed in as Ronins Agency, on ronins.co.uk. The window was about 1,330 wide. Chrome
won't open a window wider than this screen, so for 3,200 each page was scaled down until it laid out 3,200 wide.

## Pages checked

Search Console Performance, Google Analytics Overview, Channels, Visits and Products, Clarity Overview, Visibility
Overview, Google Business Profile, Tracked websites, Site structure, Keyword research, Generative Search Mentions, Bing
Webmaster Performance and Insights Cannibalisation.

On each page:

- Every chart opens with its numbered bar, 01, 02 and on, with Download on its right. No chart was left without one.
- Every drop-down shows its label, such as COUNTRY United Kingdom.
- No row of buttons switches a view.
- Nothing scrolls sideways, and no table is wider than its box.
- Parts sit 36px apart, measured on Channels.
- The offices table is one line a row, with Off map and the address on hover.

## What the fresh helper found, and what was done

A helper that didn't build this read the shared parts and the client pages against the library.

| Found | Done |
|---|---|
| Plain grey words handed to a figure stayed under the number | Fixed in `Figure`: they go into the (i) |
| The Insights reports drew their own part headings | Fixed: each part opens with its numbered bar |
| Search Console's page and keyword screens titled their table by hand | Fixed: a numbered bar |
| 35 page stacks were 24px apart | Fixed: 36px |
| Google Analytics' tables stack a share under a number in one cell (`AnalyticsCells.tsx`) | Fixed: one line, "31 · 100.0%", the rate on hover |
| A page cell stacks its old address under the new one (`PageLinkCell` with `was`) | Not changed |
| Headings typed by hand on Calls, Settings and the notices | Not changed. Not charts or tables |
| `emphasis` is still passed to some figures and does nothing | Removed from the part and all 61 files |

## At 3,200 wide

| Page | Sideways scroll | Tallest chart | Chart words | Hero boxes |
|---|---|---|---|---|
| Google Analytics → Channels | None | 240px | 11px | 4 across |
| Search Console → Performance | None | 420px | 12px | 4 across |
| Visibility → Site audit | None | 260px | | 5 across |
| Insights → Cannibalisation | None | | | 4 across |

No chart grew with the screen, and no table was wider than its box.

## Still to do

- Site structure's two share bars in one cell, a part approved earlier, kept unless Anthony says.
