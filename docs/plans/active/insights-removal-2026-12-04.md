# Taking the Insights section out, to start again (4 December 2026)

Anthony, 4 December 2026, after a walk through all 25 Insights pages on ronins.co.uk: "i hate the entire section", "its
pointless and useless right now", then "i want to delete the insights section and start again". Asked what Insights is
for: "the whole point of the insight section is to take all the data sources together and see what additional things can
be found. AI is great at looking at data at scale and numerous data sources. I don't know what we will find out. I think
there will be treasure in there somewhere that only Hakken could find."

He said yes to the five points below ("Yes, go ahead").

**Status:** built on dev, 4 December 2026. Commits stay local; nothing is pushed until he says.

## Why

- Every page was still the look approved on 11 October, before the lean tables, tick-list filters, one-line boxes,
  standard SEO terms and the reading age of 12. Pages ran five to eight screens (Executive summary 37 charts, What
  brings enquiries 7 tables and 26 charts). Nine pages had one-choice filters and three had tables of 8 or 9 columns.
- The run checked a fixed list of about 35 known patterns. Most are now found by each section's own eye. Only one,
  "One story across sources", was the open, cross-source kind he wants.
- It still asked Google Analytics for its own history (`insightHistoryWork.ts`), against the 29 October rule that
  Insights reads only what the sections saved.

## The five points (agreed)

1. **The eye on every page stays.** Its words are written by the Insights team's specialists (`insightsAsk.ts`,
   `insightsToolAsk.ts`, `insightsTools.ts`, `insightsTeam.ts`) and saved in tables in `insightsSchema.ts`
   (`seesAnswers`, `seesEvalPages`). All of that is left alone. The agents keep their roles.
2. **Fixes for you goes from Visibility's Local and Reviews pages.** The Insights run wrote those fixes
   (`insightsDrafts.ts`), so no new ones would come. A fix's own page forwards to Local.
3. **Ask Hakken's reads of keyword cannibalisation and page decisions go.** They read the run's results, which stop.
4. **Site structure review goes too.** It's part of the section. Git keeps it for the new Insights.
5. **The saved findings and reports stay in the database for now.** Only the code goes. The tables stay in the schema
   so the rows are kept.

## What goes

- The menu item and all 25 pages under `/app/insights`, with their click-throughs. Old addresses forward to the
  Dashboard.
- Admin → Insights (runs and patterns), and the Insights schedule on a company website's Schedules tab.
- The weekly run, the daily quick check, the money-page checks, the history Insights fetched from Google Analytics, the
  open findings' page reads, and the volumes and difficulty Insights bought. A schedule that still starts the Head of
  Strategy, or a specialist's Run button, now ends at once and says the section was taken out.
- The eye's entries and own rules for the Insights pages.
- Their words in English and Italian, their saved looks and tests, and their entries on the frozen lists.

## What stays

- The eye's writers and saved words (point 1), and the Insights team's agents in Admin → Agents.
- Reading room's counts (`insightsCounts.ts`, `insightsCountsSchema.ts`, `insightsMigrations.ts`), which only share
  the name.
- Every table in `insightsSchema.ts`, with its rows (point 5), and its keep rules.
- The step chains `INSIGHTS` and `STRUCTURE` stay in `collectionStepsSchema.ts`, as dev holds closed rows of both. A
  step booked on either now ends at once.

## Built

All on dev, 4 December 2026, in one local commit. About 32,000 lines came out of some 245 files.

**The pages.** `/app/insights` and every page under it, Admin → Insights and the Insights schedule on a website's
Schedules tab are gone. `app/insights/[[...rest]]` forwards any old address to the Dashboard, and
`admin/insights/[[...rest]]` to Admin → Agents. The menu item, its crumb and icon in the header, and its row on both Features
pages went too.

**The feature switch.** `insights` came out of `MENU_FEATURES` (`convex/utils/coreModules.ts`). A company's saved
"off" list that still names it is read without it. Usage still names past Insights charges (`insights.menu.pages`
stays in both languages for that, and the credit section stays).

**The runs.** The weekly run, the daily quick check, the money-page checks, the history fetched from Google Analytics,
the open findings' page reads and the site structure review are gone. `convex/insightsRetired.ts` is what's left: an
Insights agent's run ends at once and says why (`closeRetiredRun`), and a step booked on the `INSIGHTS` or `STRUCTURE`
chain closes every open step of both (`retiredStep`). Google Analytics' run end and its connect no longer forget
Insights' counted history.

**Data no longer bought.** Nothing read ChatGPT mentions or the buyer panel but Insights, so neither is bought now
(`buyerPanel: null`, `chatGptMentions: null` in `convex/collectionParts.ts`; `convex/brandRadar.test.ts` holds it).
The volumes and difficulty Insights bought for its own pages went with its run.

**Ask Hakken.** The `assistant-insights` connector and its read are gone (keyword cannibalisation, page decisions and
the rest of the run's results). As the tool was installed and bound on dev, the Assistant now takes any tool from a
retired connector off itself on its next use (`RETIRED_ASSISTANT_CONNECTOR_KEYS`, `unbindConnector` in
`convex/hakkenAssistant.ts`), so the model is never offered it.

**The eye.**
- Insights' own entries and rules are gone (`screenEntries/insights.ts`, `own/insights*.ts`). The four helpers the
  Dashboard's eye shares moved to `own/wholeMoved.ts`.
- Search Console's Keyword cannibalisation eye no longer offers its step to Insights' page, which is gone. Its
  `seeCannibalisation` words went in both languages.
- The audit eye no longer reads money pages, which only the Insights run wrote.

**Visibility.** Fixes for you is gone from Local and Reviews, and a fix's own page forwards to Local.

**Code kept but trimmed.** The pure helpers in `convex/utils/insight*.ts`, `structureReview*.ts` and
`moneyPageChecks.ts` were cut to what live code still imports: the validators the schema uses, the brief texts the eye's
writers use, `formatFact`, `typedNumbers` and `couldBeChance`. Their tests were cut to match, and small tests were
written back for the three helpers still used.

**Words.** 1,926 keys came out of each language, the same in English and Italian. The frozen lists shrank to match:
table columns 41 to 34, reading age 150 to 110, word style by 141, the screen kit by nine files, the code-first brief
ceilings 69 to 49, and `insightsReadKiB` came off the code ratchets.

**A package.** `@react-pdf/renderer` was used only by Insights' report PDF, so it was uninstalled.

**Indexes.** The kept Insights and structure review tables keep their rows but lost the 23 indexes nothing reads now,
as `convex/indexUse.test.ts` asks; the new section adds back what it reads. Two more went the same way: the crawl's
`siteCrawlPages.by_pull_inbound`, read only by the Insights reading, and `wikiSourceChanges.by_status`, which nothing
had read before either.

**Smaller leftovers.** The `PAGESPEED_API_KEY` setting came off the optional keys, as only the money-page checks read
it. Search Console's "See the strategy" step words went, used only by Insights' strategy page. The saved looks of the
24 Insights pages went with their tests, and Reviews' saved look lost the Fixes for you table. The guides about the
removed pages, in `docs/developer/` and `docs/end-user/`, each carry a dated note under their title, and the route
list now names the two forwards.

**Left as it is.** An Insights agent's Instructions page in Admin → Agents still shows the fixed rules the old run
added to its brief (`fixedRulesFor`). The eye's writers don't read them.

**Kept, as agreed.** The eye's writers (`insightsAsk.ts`, `insightsToolAsk.ts`, `insightsTools.ts`, a slimmer
`insightsTeam.ts` that sets up the team and no schedule), the Insights team's agents and roles, every table in
`insightsSchema.ts` (now kept for ever, `INSIGHTS_KEPT` in `convex/keepRules.ts`), Reading room's counts, and the
`INSIGHTS` and `STRUCTURE` chain names.

**Left for Anthony.** The schedule "Insights: the team's run" (daily at 07:00) in Admin → Schedules still fires. Each run now ends at once,
so it costs nothing, but it can be switched off there.
