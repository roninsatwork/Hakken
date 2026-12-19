# Key topics hidden when Insights is off, 2026-12-19

**Status, 2026-12-19:** built on Anthony's "Go" the same day, and on the dev
backend. Checked in his Chrome: More Handles doesn't list Key topics and its
old links open the Dashboard. Ronins still lists its nine. Committed to dev.

**Progress:** 100% built, and committed on his word the same day.

## What Anthony said

On 18 and 19 December 2026:

- Of More Handles' Key topics page in Settings: "waht does this pge do"
- Of a plan to hide Key topics for companies without Insights: "Write the plan"
- Of building it: "Go"

The rest of this plan is the writer's advice, not his words.

## The problem

Key topics are only used by Insights. More Handles has Insights switched off,
but its Settings still show Key topics. Someone there can:

- add topics that show up nowhere
- press Add topics from your website and spend 2 credits for nothing
- set off work nobody sees. More Handles has saved topics from when Insights
  was on, so a new key topic would pay AI to sort them again.

## Who it changes

Read from the dev deployment on 19 December 2026.

| Company | Insights | Key topics after this |
|---|---|---|
| Period House Group (More Handles) | Off | Hidden |
| Hurtwood House | Off | Hidden |
| Conterra Ops | Off | Hidden |
| Ronins Agency | On | No change |
| Korda | On | No change |
| National Extension College | On | No change |

The three companies that lose the page have no key topics saved. Nothing
anyone wrote is hidden.

## What changes

1. **The menu.** Settings → Your websites → morehandles.co.uk no longer lists
   Key topics. Names and business, Countries and Collection stay.
2. **The pages.** An old link to Key topics, or to one of its add or change
   pages, opens the Dashboard. Tracked keywords already does this when
   Visibility is off.
3. **The server.** It refuses to read or change key topics for a company with
   Insights off. Super admins still pass this check, as they do for every
   section.
4. **Work in the background.** With Insights off, a changed topic no longer
   sorts the keywords again.
5. **Auto Setup.** It stops looking for key topics when Insights is off. It
   does everything else as before.

No topics are deleted. There are no new words on any screen, so there's
nothing to draw.

## When Insights is switched on

Key topics comes back to the menu at once, with any topics saved before. If
there are none, the next monthly build reads them from the website's own
pages. That already happens today.

## How it's built

| Part | Change | File |
|---|---|---|
| Menu | List Key topics only when `on(MENU_FEATURES.insights)`, as the tracked pages do | `src/app/(dashboard)/app/settings/websites/[siteId]/layout.tsx` |
| Pages | A new `topics/layout.tsx` with the shared `CapabilityGate`. Not `TrackedSectionGate`, which also sets Visibility's dates | `src/app/(dashboard)/app/settings/websites/[siteId]/topics/` |
| Server | The three queries become `moduleQuery` and the seven mutations `moduleMutation`, all with `module: MENU_FEATURES.insights`. The mutations take `guard: "admin"`, or any member could change topics | `convex/keyTopics.ts` |
| Sorting again | `sortIfSettled` stops when `insightsOn` says no | `convex/keyTopics.ts` |
| A sort already waiting | `startSort` stops too, as Insights can go off while it waits for a monthly build | `convex/topicKeyStore.ts` |
| Auto Setup | `topicsEmpty` became `topicsWanted`, true only when `insightsOn` says yes and there are none | `convex/autoSetupSteps.ts` |
| Guard | Name the `topics` folder as Insights' own, and hold its layout to the gate | `src/section-gate-drift.test.ts` |

The menu's count comes from `mySiteSettings`, which every Settings page
reads. That stays open.

A change made within three minutes of Insights going off isn't sorted when it
comes back on. The next topic change or monthly build sorts it. A monthly build
already running when Insights goes off still finishes, as before.

## Tests

- The menu leaves out Key topics with Insights off and shows it with Insights on.
- Each Key topics page sends people to the Dashboard with Insights off.
- With Insights off, the server says no to a company's admin.
- A member who isn't an admin still can't change topics with Insights on.
- A topic change with Insights off sorts nothing.
- Auto Setup with Insights off saves no topics and asks no model for them.
- The look tests for Key topics and Settings still pass.

Then look at it in Anthony's Chrome, through his menu. More Handles shouldn't
list Key topics, and Ronins should. A helper that didn't build it checks the
pages against `docs/developer/page-checklist.md`.

## Cost and risk

- No AI runs, credits or Google requests are needed to build or check it.
- The main risk is loosening who can change topics. The admin guard and its
  test cover that.
- It can be undone by putting the old code back, as no saved data changes.

## Waiting on Anthony

His word to commit.
