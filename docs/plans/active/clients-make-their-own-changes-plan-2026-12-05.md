---
product: Hakken
documentation_type: Plan
feature_area: Generative Search, Fan-out queries and Tracked questions
status: Built on dev, not committed
last_reviewed: '2026-12-05T12:00:00+00:00'
---
# Clients make their own changes on Fan-out queries and Tracked questions

**4 December 2026.** Anthony: "i need a way for the clients to be able to add queries and fan out queries from the front
end. i dont want them to be reliant on super admin to do all this". Every action below is a super admin's today
(`convex/promptFanOut.ts`, `convex/websiteCanonical.ts`). He said yes to moving all nine to the client's own screens,
then "Yes, redraw it", and on the redrawn canvas, **"Yes, that's it"** (5 December).

Drawn on the canvas "Clients make their own changes on Fan-out queries and Tracked questions",
https://claude.ai/artifact/WWFWttCHXq1MydwH3Us3fY, at version `1796408338-5db8`. The boards, their source
(`main.tsx.txt`) and the canvas notes are in `docs/plans/assets/clients-add-their-own/`; the pictures are in `look/`.
**The boards are the spec.** Every line on them was checked against the code by fresh readers, over five rounds.

## The nine actions

| | Today | On the boards |
|---|---|---|
| Add a search | Super admin (`addPromptFanOutQuery`) | Client: Add a search, a page of its own |
| Track a search | Client already (`trackSiteFanOutQuery`) | The same Track tick, kept |
| Change a search | Super admin (`editPromptFanOutQuery`) | Client: the pencil opens Change the search |
| Delete a search | Super admin (`removePromptFanOutQuery`) | Client: the bin, then a yes or no |
| Undo a delete | Super admin (`restorePromptFanOutQuery`) | Client: Undo in a notice straight after |
| Add a question | Client, by asking it (10 credits) | Client: Add a question, a page of its own, no ask |
| Change a question | Super admin (`editWebsiteQuestion`) | Client: the pencil opens Change the question |
| Pause a question | Super admin (`setWebsiteQuestionActive`) | Client: pause and play icons on the row |
| Stop tracking | Client already (`stopTracking`) | The same, kept |

Everyone who can only read sees none of these buttons, Track included.

## What the screens show (binding)

**Fan-out queries** (`/app/generative-search/<site>/fan-out`), `Main.dc.html`:

- Header: Fan-out queries, "The searches AI assistants ran for the questions you track, and any you added yourself."
  One primary action, Add a search.
- Chart, unchanged in kind: Searches each assistant ran, a bar for each assistant whose searches are kept (every one
  but Google AI Mode, which shows no searches), split by intent, with the Intent tick list.
- The table, All searches: Search, Assistants (a count, the names on hover), Times run, Last run, Track (a tick), then
  the pencil and the bin. Name plus five, as the table rule allows. A search a client added shows "–" in Assistants,
  Times run and Last run.
- Inside the table's box: Find a search, then three tick lists, Show (Run by the assistants, Added by you), Assistant
  and Question. Every heading sorts. The bar under the title says how many searches are tracked and the most allowed
  (200 to start, `fanOutTrackedPerSite`).
- `FanOutAdd.dc.html`: Search and Question (a drop-down of the questions tracked), and the tracked count notice.
- `FanOutEdit.dc.html`: Search only, the question named under it. "The old search comes off this question's list for
  good, with every way of wording it. The new words take its place."
- `FanOutDelete.dc.html`: "Delete this search?", Keep it or Delete the search.
- `FanOutUndo.dc.html`: "You deleted “…”." with Undo, above the chart.

**Tracked questions** (`/app/generative-search/<site>/tracked`), `Tracked.dc.html`:

- The same header and three boxes as today, with Credits a check counting only questions asked (a paused one isn't).
- The table: Question, Status (Asked at every check, or Paused), Added, then the pencil, pause or play, and the bin.
- `TrackedAdd.dc.html`: Your question, and the notice of 6 credits a check and the 10 a website can track.
- `TrackedEdit.dc.html`: Your question, filled in. "The new words are asked from your next monthly check. The old
  words' answers and searches come off this question."
- `TrackedStop.dc.html`: Stop tracking this question?, unchanged in kind.

## New code the build needs

1. **Client versions of the super admin's actions**, each refusing people who can only read, as `requireAsker` does in
   `generativeAsk.ts`: add, change, delete and undo a search; change and pause a question.
2. **Track refuses people who can only read.** `trackSiteFanOutQuery` doesn't today.
3. **Delete and change take off every way a search is worded, for good.** Today they take off one wording.
4. **A search a client adds or changes shows on Fan-out queries.** `listAngles` reads only what the assistants ran, so
   today an added search is seen only in Admin and on AI Overview gaps. Its own page must show its question too
   (`keywordAngle` returns nothing for it).
5. **Add a question without asking** reuses Brand radar's `trackQuestion`.
6. **Stop tracking and Change stop the old searches' Google checks**, unless another tracked question has them.
   `forgetQuestion` never unticks today.

## Decided, 5 December 2026

**Questions are asked once a month, as intended.** A question added with Add a question is first asked at the next
monthly check. A client who wants answers sooner asks it on Ask AI assistants as well, for 10 credits. Anthony: "yes
this is correct".

**Generative Search and Visibility are always switched on together.** Track checks a search on Google only while
Visibility is on (`seoCollection.ts`), and ticking it cancels the search's one first check (`tick` → `dropFirstCheck`).
So a company with Generative Search and no Visibility would tick Track or add a search and nothing would be checked.
That company doesn't happen: Anthony, "they will get turned on together". The build doesn't need its own answer for
it. The canvas notes describe the code and stay as they are.

Today they are two separate switches on Features (`convex/utils/coreModules.ts`), and nothing stops a super admin
turning on one without the other. Making Features switch them as a pair was raised with Anthony and not asked for. It
isn't part of this plan.

## Built, 5 December 2026

All nine actions and all six pieces of new code, on `dev`, not yet committed. Nothing here is only drawn now.

- Backend: `convex/siteFanOutChanges.ts` (add, change, delete and undo a search, every wording of its topic at once,
  through an optional `topic` flag on `fanOutQueryChoices`), and in `convex/generativeAsk.ts` `changeTrackedQuestion`
  and `pauseTrackedQuestion`, on admin's own cores (`editWebsiteQuestionCore`, `setWebsiteQuestionActiveCore`). Track,
  and every one of these, refuse Read only and Auditor accounts. `listAngles` hides a deleted topic at once and returns
  the client's own searches as `added`; `keywordAngle` answers for one with `own`. `forgetQuestion` unticks a search the
  list put on Tracked keywords once no tracked question has it.
- Screens: Fan-out queries and Tracked questions redone to the boards, and the four pages with fields
  (`fan-out/add`, `fan-out/change`, `tracked/add`, `tracked/change`) on one shared frame,
  `generative-search/_components/GenerativeForm.tsx`. On the client's own screens a company's members keep the buttons
  and only Read only and Auditor lose them (`AccessLevelProvider`'s `policy="app"`).
- Tests: `convex/siteFanOutChanges.test.ts`, `fan-out/page.test.tsx`, `clientChangesLook.test.tsx` (each page held to
  its board's outline in `look/`), and the access rule in `AccessLevel.test.tsx`.

Six lines changed from the boards, because a fresh reader checked them against the code and found them untrue or
unclear. The chart's hint says "split by intent", as its menu is named. Assistants' hover says "or a search like it",
as it counts every wording. Add a search says it's tracked straight away "if you can track more", as at the limit it
isn't. A paused question's play button says "Ask … again at every check", as it isn't asked at once. Change the
question says the new words are asked "unless the question is paused", as a change keeps a pause. It and the Stop
tracking pop-up now say only the searches tracked from Fan-out queries stop being checked on Google, as `forgetQuestion`
leaves the rest, and that the searches you added yourself are deleted for good.

Two small departures from the boards. Tracked questions' search box keeps "Search questions…", which every other
Generative Search table says, where the board drew "Find a question…". The Change the search page shows the tracked
count notice, as the board's source does.

One thing found, not changed: two wordings are one topic only when their words match once made singular
(`utils/fanOutAngle.ts`), and "agencies" becomes "agencie", not "agency". So "AI automation agency London UK" and "AI
automation agencies London UK" are two rows on Ronins' list, and deleting one leaves the other.

## Holding the look

No new kit parts: every piece is the screen kit's (`DataTable`, `TickSelect`, `Checkbox`, `RowIconButton`, `Notice`,
`ConfirmationModal`, `DetailHeader`, `Field`, `Select`, `SaveAction`). The screens' tests hold the columns and their
order, the three tick lists inside the table's box, the buttons hidden for read-only people, and the words above.
