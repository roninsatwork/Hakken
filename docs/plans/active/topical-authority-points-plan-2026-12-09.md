# What to do: Hakken and Jev decide, the writer writes it up

9 December 2026. **Steps 1 to 4 are done: the 18 Ronins steps are live on dev, and since 10 December the monthly update makes
them itself. It's tested on saved data only, and is still paused. What's left is a real run on More Handles, which waits for
Anthony's go.**

## Changed after a review, 9 December 2026

Anthony was shown six changes and answered "Only the top level topics". They are now part of the plan:

- **Only the top-level topics get a What to do**, such as Lighting, Locks or Web design. A smaller topic inside one, such
  as "Brass wall lights", gets no advice and no page of its own. Its searches help choose and fill a step.
- **The cost has a mark to pass.** Anthony agreed "no more than $1 a website a month, aiming for about 50 cents"
  (`topical-authority-cheap-plan-2026-12-08.md`). The last builds cost $1.38 and $1.25.
- **A page is used once on the whole website**, not once a group. `/door-locks-latches.html` was in four steps of two groups.
- **Jev's "not sure" counts as a miss** in step 2's mark. Sorting More Handles' doubtful keywords, Jev was sure of 222 of 3,262.
- **A brand on none of the website's pages gets no step.** This one stays a rule in code, as it keeps made-up products out.
- **Hakken's own sentences are shown beside the writer's in step 3.** If they read as well, the writer isn't needed.

For Insights → Topical Authority, the **What to do** box on a group's page. Anthony asked for it after seeing how the SEO
Report's summary is being redone: "we are changing how report text gets written", then "Make a plan". It follows
`ask-hakken-one-team-plan-2026-12-08.md` ("Jev picks the points, the agent writes them up") and adds to
`topical-authority-cheap-plan-2026-12-08.md`. The page's look doesn't change,
but a group may show more or fewer steps than the three drawn on the canvas.

## Why

The writer is handed about 50 figures, 80 pages and 12,000 characters of the wiki, then decides everything itself. On
9 December More Handles was built with the website's own pages shown to the writer. The build was stopped after 9 of its
12 groups, with 27 steps written. Three kinds of fault were left:

| Fault | Example |
| --- | --- |
| It asks for a page the shop has | A new page for "Thumb turn lock", beside `/other-ironmongery/turn-release.html`. A new page for "Drawer runners", beside the Hettich page. All 29 runner pages found are Hettich or its Quadro range |
| It makes things up | "Feature your Blum range". No page name or title Hakken holds for the shop says Blum. Also "add customer proof", which nothing it was given says |
| It says the same page again and again | All three steps in Lighting change `/lighting/wall-lights.html`. All three in Door locks and latches change `/door-locks-latches.html` |

The right pages were on the list for the first. More rules for the writer won't fix a choice it shouldn't be making.

## Rules can go

Anthony, 9 December 2026, of the SEO Report's rules: "the direction of only 1 point never came from me" and "You can change
any rule if it makes it stronger". Then of this work: "you have the same automy to do the same". So a limit he never asked
for stays only if it makes the advice better. The first draft of this plan still had several. These go:

| My rule | In its place |
| --- | --- |
| Three steps a group, always the most missed searches | Jev scores every step the group could have. Every one worth doing is shown, best first, up to six |
| A topic must miss 100 searches a month | Jev sees the number and judges |
| A shop needs three products before it can have a new page | Jev sees how many it sells and judges |
| Only a page sharing half the topic's words counts as near | Jev is shown the 50 closest pages |
| A word on none of the shop's pages means no step | Only a brand does. Any other word, such as "sconce", is left to Jev |
| Five fixed pieces of advice, picked by code | A longer list learnt from the wiki, scored by Jev |
| 4 to 6 sentences, 15 words each, two figures at most, an address once or twice | Short and plain, as long as it needs to be |
| About 10 writing rules, each added for one bad line | The few rules in step 6 below |

**These stay, as they came from Anthony or keep the advice true:** a reading age of 12, no dashes, only things the business
sells, the website's own pages first, every number checked, nothing made up, and no page in two steps. The reading age is
measured the way the report's is now, so a search in quotes or a page's own name doesn't count against the writer.

**How many groups:** the first draft said only 12 get a What to do. The code allows 30 (`GROUPS_ADVISED`). Both websites have
12 groups with something to do, so 12 is what they need and not a limit.

## How it will work

1. **Hakken lists every topic in the group** the business sells and misses searches in.
2. **Jev picks each topic's page** from the 50 closest on the website, or says none of them sells it
   (`insights.topic-page`). When Jev isn't sure, Hakken takes the page that ranks for the topic, if it sells something.
   With no such page, the topic waits.
3. **Topics that share a page become one step**, with all their searches, in the group that misses the most with that page.
4. **Jev scores each step, and what to do on it** (`insights.topic-step`), from how many searches it would win, who does
   better and what the website has. The best are kept.
5. **Hakken writes each step as true, plain sentences**: where you stand, who does better, the page, the searches and what
   to do.
6. **The writer puts them into words that read well.** It may choose the order, join them and leave out a small figure. It
   can't add a fact, a product or a page.
7. **Code checks every number, search and page, and Jev checks that nothing was added.** A paragraph that keeps failing is
   shown in Hakken's own sentences, so a group is never left empty or wrong.

## The wiki teaches the advice

The first draft took the wiki away from the writer and put a fixed list in its place. That would have stopped "Teaches the
agents" from working. Instead:

- **The Topical Authority specialist reads the wiki once**, when its pages on the subject change, and writes a list of
  things a business can do. Such as: give each subject one main page, join pages that compete, link to a page from the one
  above it, or answer what people ask before they buy. Each says when it fits.
- **Jev picks from that list** for each step.
- **Ticking "Teaches the agents" on a new article still makes What to do better**, and the list can be read in the run's
  log. One reading costs a few cents, not one for every group.

## Already tested, for free

On More Handles' saved data, 26 of the 27 steps have a page the shop already owns. **That page was in the closest 10 for
25 of the 26**, and for both the writer got wrong (first for Drawer runners, seventh for Thumb turn lock). The other,
for "Vintage brass socket", was 43rd. So Jev is shown 50, and all 26 are in reach.

For 24 of the 26 the "right" page is the one the writer chose, so this shows the list is good enough to pick from. It
doesn't show that Jev picks well. Step 2 below tests that.

## Step 1's results, 9 December 2026

Built in `convex/utils/topicSteps.ts` and tried on both websites' saved data, with no AI and no cost. Nothing uses it yet:
the old way of writing What to do stays in the code until the picks are proven, and the monthly update is still paused.

| | More Handles | Ronins |
| --- | --- | --- |
| Top-level topics with something to do | 12 | 12 |
| Smaller topics sold, with searches missed | 461 | 71 |
| Given a page by code alone | 110 | 18 |
| Waiting for Jev | 351 | 53 |
| Steps made by code alone | 62, in all 12 | 18, in 7 of the 12 |
| Pages in two steps | None | None |
| Highest reading age | 6.5 | 6.4 |

- **The picks, read one by one by the agent that built it:** 5 of More Handles' 62 are plainly wrong, such as "brushed steel
  door handles" on the cupboard handles page. Ronins' 18 pages look right, with "design agency" on the UX page in doubt.
- **A page that ranks isn't proof it's the right one.** The aged pewter range ranks for "black sockets". So the page that
  ranks is used only where its words are close too, and Jev should be asked even then.
- **Some searches are for other companies:** "dalziel and pow", "lightwork ai" and "next bathroom lights". Jev should check
  each step's searches as well as its page.
- **The closest 50 now mix two lists**, 35 by words and 15 from the topic's own part of the website. With its own part put
  first, the Turn & Release page wasn't on the list at all. It's now 7th.
- **The totals of missed searches are too high, on today's pages too.** Google gives "stair handrail", "stair rails" and three
  more spellings one shared figure, 33,100, and Hakken adds most of them up: 162,250 for the topic. A step now gives one
  search's own figure and never a total. The totals on the Topical Authority pages aren't changed: that's Anthony's to decide.

## Step 2's results, 10 December 2026

Anthony said yes to 25 cents. **Jev cost 8.1 cents**: 5.5 for the page of all 532 smaller topics, and 2.6 for a second
question, whether each of 1,129 searches belongs on the page picked. The wiki wasn't read and no list of advice was made,
as the picks missed the mark.

A fresh reader marked a random 140 picks and all 89 steps made from Jev's first choices, without being told how sure Jev
was. They saw addresses and titles, not the live pages. "Weak" means the website has a better page.

| | Marked | Right | Weak | Wrong |
| --- | --- | --- | --- | --- |
| Picks Jev was sure of | 87 | 82 | 5 | 0 |
| Picks Jev wasn't sure of | 53 | 36 | 13 | 4 |
| Steps from every first choice that passed the second question | 89 | 83 | 4 | 2 |

- **The agreed mark was 9 in 10, with "not sure" as a miss. It got 82 of 140, about 6 in 10.** Jev was sure of 335 of the 532.
  Many of the rest are between two pages that would both do, such as Ronins' two web design pages.
- **No step asks for a new page.**
- **The thumb turn lock is still wrong** when an unsure pick is used: it went to the thumb latches page.
- **26 of the 89 steps named a search that doesn't belong**, such as "seals direct", another company.

**Worked out afterwards from the same answers, at no cost:** use only the picks Jev was sure of, and name only searches it
put at 0.7 or more. That makes 78 steps: 62 on More Handles, in all 12 topics, and 16 on Ronins, in 8 of the 12. Branding,
MVP, Mobile and AI get none. The reader had marked 68 of those pages: 66 right, 2 weak and none wrong. Six steps still name a
search the reader marked as not belonging. The 0.7 was chosen after seeing the marks, and 60 of the 228 searches weren't marked,
so a new website could do worse.

**The code:** the two questions are `insights.topic-page` and `insights.topic-search`, both off in Admin → Decisions, asked by
`topicStepJudge.ts` and read by `utils/topicPagePick.ts`. No build uses them yet. "Other" was added to the first
question's answers after the trial, as every such question must have it. The code still follows "How it will work" above
when Jev isn't sure: using only the sure picks, and the 0.7, wait for Anthony.

### After Anthony's answer, "For ronins we need branding and ai"

- **Only picks Jev is sure of are used**, and a step names only searches at 0.7 or more (`topicPagePick.ts`).
- **A top-level topic left with no step gets a second look.** Where Jev put half or more on one page, each missed search
  is checked against its first two pages, and the page that suits more of them wins (`tornBetween`, `settledBySearches`).
- **Ronins now has 18 steps in 10 of 12 topics.** Branding has `/brand-design-agency/`. AI has
  `/ai-software-development-company/` and `/ai-consultancy/`. MVP has none, as Jev leaned to no page. Mobile's one
  topic is in Application's step for `/mobile-app-developers/`. More Handles still has 62 in all 12. Nobody has marked
  the new Branding and AI steps blind.
- **The wiki was read once, for 6 cents.** It gave 10 things to do. 9 passed, and "add real proof" measured 12.2 against
  12, so it was shortened by hand for the trial.
- **Jev couldn't pick from them.** It was sure of 16 steps in 80, and 8 of those 16 said to join two pages. It chose
  joining pages for 30 steps, 11 of them with no other page ranking instead. That question was taken out again.
- **Spent on step 2 in all: 14.8 cents of the 25.**

### Can Jev see what a page already has? 10 December 2026

Claude told Anthony that Ronins' AI page had no client quote, from a search for words like "testimonial". It has one. He
said every service page has quotes and case studies, on 42 pages. So Jev was tested on seeing them before it advises.

- **What was read:** 42 service pages, `/treasure-trails/`, the home page and 11 others, mostly articles. What is really
  there was taken from the live pages' own sections first.
- **Client quotes: 55 of 55 right**, asked once on the whole page. The 42 pages with one scored 0.96 or more. The 13
  without scored 0.10 or less. One of those is a service page, `/creative-digital-agency/`.
- **Case studies: 40 of the 42 service pages found.** `/ai-services/` scored 0.30 and `/ai-agency/` 0.50. The question
  asked for work for a **named** client, and those two pages' case studies name none ("Healthcare client"). The question
  was at fault. It hasn't been asked again without that word, as the rule was to stop at the first miss.
- **Asking about each part of a page was worse.** Three pages with no quote reached 0.35 to 0.46. The whole page is better.
- **Hakken marks 33 of Ronins' pages as services, not 42.** Both brand pages and `/ai-services/` are among those unmarked.
- **Cost: about 6.4 cents**, 2.6 for reading 26 pages and 3.8 for Jev. Asking on whole pages only
  would have cost Jev 1 cent.

### The checks, run on Ronins' 18 steps, 10 December 2026

Anthony said yes to 15 cents. It cost about 11.7.

- **The case study question was fixed and passed.** It found all 42 Ronins service pages, the lowest at 0.61. On 48 pages
  of six other websites, marked blind by two readers, quotes matched on 48 and case studies on 47. The readers
  couldn't settle the last.
- **The wiki gave 9 checks** (`utils/topicPageChecks.ts`), such as whether the page says what the work costs. Three were
  over reading age 12 and were shortened by hand. A build would need a way to put those right.
- **A third reader marked Ronins' 18 pages blind on all 11 checks, 198 answers. None clashed.** All 22 things Jev called
  missing were missing. It wasn't sure on 45, which are never shown.
- **The check on searches is weaker.** The reader found 38 of 49 searches plainly covered, 7 arguable and 4 not. Jev
  caught 1 of those 4. It missed that `/web-development-company/` never says PHP.
- **So "Say what you do for each one" is wrong for most steps.** The page mostly says it already.
- **Real gaps:** Branding gives no idea of cost, and Plug & Play's does. UX design never says how long work takes. iOS
  never speaks of hybrid apps, though its title does. Web development never says PHP, and names no certificate where
  Lightflows names two. Digital strategy gives no idea of cost, but the page beside it is an article, so that's weaker.
- **A missing certificate with no page to compare is poor advice**, as on `/custom-web-design-agency/` and
  `/ai-consultancy/`: the business may hold none.
- **What may be holding the pages back is links from other websites.** Ronins' strength is 300, and the four tracked
  websites' 394 to 453 (27 November). In the links held, 12 of the 18 pages have one linking website or none. All 18 are one click from the
  home page. Links to the tracked websites' own pages aren't held, so this can't be compared page by page.

## The work, with a stop before each spend

| Step | What happens | AI cost |
| --- | --- | --- |
| 1 | Take out the rules above. Build the page list, the joined steps and the plain sentences. Test on the saved data of both websites | None |
| 2 | The specialist reads the wiki and writes its list. Jev picks the pages and the steps for More Handles and Ronins. Each is checked against the real pages. **Anthony sees the picks** | 25 cents at most |
| 3 | Write two groups, one from each website. **Anthony reads them** | 25 cents at most |
| 4 | Build Ronins, then More Handles. Read every step against the real pages | Said after step 3, from what it really cost |
| 5 | Full checks, a fresh read of any new words, and a local commit | None |

- **The mark for step 2:** at least 9 in 10 picks right, with "not sure" counted as a miss, and no new page asked for where
  one exists. Below that, the work stops and Anthony is told.
- **The mark for step 4:** no made-up product, no page asked for that exists, no page in two steps anywhere on the website,
  and no more than $1 for a website's month.
- **What a group costs today:** about 11 cents, and about half of that or more is the writer thinking. With less to
  decide it should cost less. That's a guess until step 3.
- **Spent on 9 December since "Fix it":** about $1.40.
- **Time:** about a day and a half.

## Working beside the other agent

The SEO Report's new parts are committed on this computer (`401e688a`, `c2f96e46`), so nothing here has to wait. The checks
both use move to one shared file rather than being copied. Both pieces of work add to `decisionRegistry.ts` and the two
message files, so each commits only its own lines.

## Kept, and taken out

- **Kept from today's uncommitted work:** the website's own pages, the groups from a shop's own sections, the check on
  what the business sells, and opening one of your pages that doesn't rank yet.
- **Taken out:** the writer's list of 80 pages, its choice of page, the rules that tried to police that choice, and the limits
  listed under "Rules can go".
- **The monthly update stays paused** until step 4 passes.

## The 18 steps rewritten (10 December 2026)

Anthony, 10 December 2026: "Yes, rewrite them". Built from the saved answers, with no new AI or page-reading spend. Code
writes every sentence (`stepSentences` in `convex/utils/topicSteps.ts`, `convex/utils/topicPageChecks.ts`).

The rules, for any website:

- **A gap is said only where the page plainly lacks it and the tracked website's page plainly has it.** With no page to
  compare, or only an article, nothing is called missing.
- **The cut-off for "missing" went from 0.1 to 0.25.** In 294 answers marked blind, nothing that was there scored under 0.52.
  One that could be argued either way scored 0.15.
- **What most pages lack is said once for the whole website**, where at least three tracked pages have it.
- **A search's word the page never says** is named, with "If you offer". Where the title says it, the step says so.
- **An article is asked for** only where the tracked website ranks with one and the website has no other page on it.
- **No gap:** get more websites to link to the page, with the number found. Lost and broken links aren't counted.
- **Ahead of every tracked website:** put other pages first.

A fresh reader read all 18 pages whole and every step, twice. The first read found three wrong counts: two counted lost links,
and one said 16 pages name nobody when all 18 don't. The second found none. Their last wording points were then fixed.

Still weak:

- The example for `/ux-design-agency/` gives a time for websites and for one redesign, not for UX work in general.
- Links are the likely reason where no gap was found, not a proven one. Links to the tracked websites' own pages aren't held.
- Ten steps give the same link advice, so a topic's page joins its own into one.

### On Ronins' pages, 10 December 2026

Anthony, 10 December 2026: "Yes, go ahead". The steps are on Ronins' newest build (`ys893r8q72e1kytd11kz5w1szh8kr5zy`), saved
beside the older advice (`insightGroupAdvice.steps`), which is kept and no longer shown. No AI was asked.

- **Ten top-level topics show them.** Pages that need links are one step in each topic, and pages that can wait come last.
- **Topics, the front page, has a What to do box** for the one step about every page (`WHOLE_WEBSITE`).
- **The eye is handed the steps' headings**, so its advice doesn't go against them. Not pressed, as a press costs money.
- **Mobile points to Application's What to do** (`insightGroupAdvice.stepsIn`; Anthony, 10 December 2026: "Hide it"). Its older
  advice asked for a new page for "mobile technologies", which `/mobile-app-developers/` is for.
- **MVP still shows the older advice**, a new page for MVP development. None is in Hakken's list of Ronins' pages.
- **The monthly build makes these steps itself** since 10 December. See "In the monthly update" below.

### The steps

#### For the whole website
- On each page that sells your work, name a real person on your team who does or leads this work. We read 18 of your pages and didn't find this on any of them. See how it's done on chilliapple.co.uk/bespoke-software-development-agency and lightflows.co.uk/web-development-agency.

#### Design
1. On /ux-design-agency/, tell buyers how long the work takes. See plugandplaydesign.co.uk/ui-ux-design-agency/ for an example. Your page could come up for "design agency". People search "design agency" 2,900 times a month, and you don't rank for it. You rank for 16 of the 81 keywords like this, 5 of them on Google's page one. plugandplaydesign.co.uk ranks for 63, one of them on Google's page one.
2. Get more websites to link to /web-design-london/. We found 5 that do. Ask clients and partners to link to it from their websites. Your page could come up for "web design agency" and "design website company". People search "web design agency" 3,600 times a month, and you don't rank for it. You rank for 100 of the 355 keywords like these, 26 of them on Google's page one. plugandplaydesign.co.uk ranks for 262, 63 of them on Google's page one.
3. Get more websites to link to /responsive-web-design-agency/. We didn't find any that do. Ask clients and partners to link to it from their websites. Your page could come up for "responsive web design". People search "responsive web design" 880 times a month, and you don't rank for it. You rank for 18 of the 39 keywords like this, 14 of them on Google's page one. pixelfield.co.uk ranks for 22, 9 of them on Google's page one.
4. Get more websites to link to /seo-agency/. We found 6 that do. Ask clients and partners to link to it from their websites. Your page could come up for "seo in surrey", "seo company in surrey", "ecommerce seo agency london" and "seo services company london". People search "seo in surrey" 260 times a month, and you don't rank for it. You rank for 1 of the 21 keywords like these, and it's on Google's page one. lightflows.co.uk ranks for 15, none of them on Google's page one.
5. Put your other pages before /custom-web-design-agency/ for now. No website you track ranks for as many of its keywords. You rank for 12 of its 14 keywords, 4 of them on Google's page one.
6. Get more websites to link to /digital-marketing-agency/. We found 1 that does. Ask clients and partners to link to it from their websites. Your page could come up for "website marketing london", "design marketing digital", "marketing agencies guildford" and "web design and digital marketing company". People search "website marketing london" 90 times a month, and you don't rank for it. You rank for 8 of the 20 keywords like these, 6 of them on Google's page one. plugandplaydesign.co.uk ranks for 19, 3 of them on Google's page one.

#### Development
7. On /web-development-company/, name any certificates you hold. See lightflows.co.uk/web-development-agency/ for an example. If you offer "php web development", say so on /web-development-company/. The words on the page never say "php". Your page could come up for "dev websites", "website development agency", "php web development" and "php web development company". People search "dev websites" 8,100 times a month, and you don't rank for it. You rank for 17 of the 235 keywords like these, 8 of them on Google's page one. lightflows.co.uk ranks for 195, 77 of them on Google's page one.

#### Application
8. Get more websites to link to /mobile-app-developers/. We found 1 that does. Ask clients and partners to link to it from their websites. Your page could come up for "app developer", "mobile technologies", "app company uk" and "mobile apps business". People search "app developer" 1,300 times a month, and you don't rank for it. You rank for 101 of the 272 keywords like these, 41 of them on Google's page one. pixelfield.co.uk ranks for 226, 184 of them on Google's page one.
9. Say on /ios-app-development/ that you offer "hybrid app development". "hybrid" is in the page's title, but not in the words on the page. Your page could come up for "ios developer", "application development ios", "ios app development services" and "hybrid app development companies". People search "ios developer" 390 times a month, and you don't rank for it. You rank for 5 of the 30 keywords like these, 3 of them on Google's page one. chilliapple.co.uk ranks for 22, 21 of them on Google's page one.
10. Get more websites to link to /web-application-development/. We didn't find any that do. Ask clients and partners to link to it from their websites. Your page could come up for "develop web app". People search "develop web app" 590 times a month, and you don't rank for it. You rank for none of the 6 keywords like this. chilliapple.co.uk ranks for 5, 2 of them on Google's page one.

#### Branding
11. On /brand-design-agency/, share your prices or explain what changes the cost of your work. See plugandplaydesign.co.uk/brand-design/ for an example. Your page could come up for "brand designers", "brand development company uk", "branding company" and "branding as a service". People search "brand designers" 6,600 times a month, and you don't rank for it. You rank for none of the 17 keywords like these. plugandplaydesign.co.uk ranks for 9, 2 of them on Google's page one.

#### Ecommerce
12. Get more websites to link to /ecommerce-web-development/. We found 2 that do. Ask clients and partners to link to it from their websites. Your page could come up for "website design and ecommerce", "ecommerce site development" and "development ecommerce website". People search "website design and ecommerce" 1,300 times a month, and you don't rank for it. You rank for 6 of the 137 keywords like these, 3 of them on Google's page one. chilliapple.co.uk ranks for 123, 112 of them on Google's page one.

#### Software development
13. Get more websites to link to /bespoke-software-development-company/. We found 1 that does. Ask clients and partners to link to it from their websites. Your page could come up for "s/w development", "software development agency", "software consultants" and "software development outsource company". People search "s/w development" 1,600 times a month, and you don't rank for it. You rank for none of the 62 keywords like these. chilliapple.co.uk ranks for 40, 35 of them on Google's page one.

#### Shopify
14. Get more websites to link to /shopify-development-agency/. We found 1 that does. Ask clients and partners to link to it from their websites. Your page could come up for "shopify developers", "shopify web design company" and "shopify agency". People search "shopify developers" 880 times a month, and you don't rank for it. You rank for 1 of the 25 keywords like these, but not on Google's page one. chilliapple.co.uk ranks for 25, 13 of them on Google's page one.

#### AI
15. Get more websites to link to /ai-software-development-company/. We found 4 that do. Ask clients and partners to link to it from their websites. Your page could come up for "artificial intelligence developers", "ai companies in london", "hire artificial intelligence developers" and "hire ai developer". People search "artificial intelligence developers" 480 times a month, and you don't rank for it. You rank for 3 of the 11 keywords like these, all on Google's page one. lightflows.co.uk ranks for 7, none of them on Google's page one.
16. Put your other pages before /ai-consultancy/ for now. No website you track ranks for as many of its keywords. You rank for 32 of its 39 keywords, 13 of them on Google's page one.

#### Digital
17. If you offer "digital transformation", say so on /digital-strategy-agency/. The words on the page never say "transformation". People search "digital transformation consultancy" 390 times a month, and you don't rank for it. You rank for none of the 21 keywords like this. plugandplaydesign.co.uk ranks for 21, 3 of them on Google's page one.

#### Website
18. Write an article for people who search "web maintenance uk". Link it to /software-support-and-maintenance/ and back. chilliapple.co.uk ranks with an article, chilliapple.co.uk/blog/website-maintenance-cost-uk. The article could come up for "web maintenance uk" and "charges for website maintenance". People search "web maintenance uk" 210 times a month, and you don't rank for it. You rank for none of the 5 keywords like these. chilliapple.co.uk ranks for 5, 3 of them on Google's page one.

## In the monthly update, 10 December 2026

Anthony answered "Yes" to building the steps into the monthly update and testing them on saved data for free.

- **What it does** (`convex/topicAdviceRun.ts`, planned in `convex/utils/topicStepWork.ts`): Jev picks each topic's page and the
  searches that belong on it. Hakken reads those pages and the best tracked website's. Jev answers the checks on both, and code
  words the steps. The writer is gone: the specialist now writes only the list of checks, one for shops and one for businesses
  that sell their work, and again only when the articles that teach the agents change.
- **If it's stopped** it carries on where it was. Each answer and page is saved as it comes, so nothing is asked or bought twice.
  If Jev, the AI or the page reader can't be reached, it waits ten minutes, twice at most, then does without and says so in its log.
- **A page that couldn't be read whole** is never said to lack anything. Its step only says what to check.
- **Limits:** 30 groups and 600 topics a website. More Handles has 12 groups and 461 topics to ask about.
- **Tested on Ronins' saved data, with the answers already paid for:** the whole stage ran, with an outage put in the middle. 12 of
  13 parts came out word for word as they are on the page. The other differs by one closing slash. More Handles' saved answers
  give the same 62 steps on the same pages.
- **Reviewed by a second reader of the code.** Fixed: a short outage of the page reader marked pages as unreadable for the month, one
  bad page stopped the rest being read, a large shop could take over a minute to plan, and a fault in clearing up could fail a
  finished build. A page that sends people on to another is now told nothing from the other's words.
- **The run's spend limit doesn't count Jev's answers**, which have their own record. The number of questions is limited instead.
- **Pages are read without their menu and footer**, as they were when the checks were tried. All 18 Ronins pages kept their main
  heading and client quotes.
- **Off until switched on:** the three questions `insights.topic-page`, `insights.topic-search` and `insights.page-check` in Admin →
  Decisions. With them off, the update still runs, reads no pages and says only what to check.
- **The 11 checks tried on Ronins are saved on dev** as the list for businesses that sell their work.
- **Not tested:** a shop's list of checks, which the specialist hasn't written yet. No real run has been made.
- **What it should cost:** about 45 cents for More Handles the first time and 35 a month after, against $1.25 before. About 15
  cents a month for Ronins, against $1.38.

## Like for like, and top 3, 10 December 2026

One More Handles update ran for 41 cents (57 steps). It wasn't good enough: 26 steps said "Put your other pages before…", because the
shop had all 5,397 of its keywords saved and each tracked website only its top 1,000. Anthony: "we need to keep this like for like",
"as we are only collected … once a month we can increase the tracked website limits", then "Yes, go ahead".

- **A tracked website keeps as many keywords as the website it's compared with** (`resolveSiteDataLimits`), up to 10,000, still once a
  month. Korda, More Handles and Ronins go to 10,000. National Extension College and Hurtwood House keep 1,000 on both sides, as their own
  websites do, until their limit is raised in Admin.
- **What it costs:** about $9.87 more a month (Korda $6.29, More Handles $3.46, Ronins 12 cents). It starts with each one's next
  collection. On 10 December only Ronins' monthly collection is switched on (the 2nd). The rest are off, so their lists stay short until
  they're switched on or collected by hand. Clients are charged 3 credits for 1,000 keywords: about 142 more a month for Korda, 78 for More Handles and 3 for Ronins.
- **A top 1,000 bought earlier in the month is bought again with the rest**, so a list is always one day's.
- **The old clean-up job no longer deletes** tracked websites' keywords past 1,000 (`seoCleanOut.ts`).
- **The topic map's hover shows Top 3** in place of Top 10. Every saved map was filled from the places already saved, for free
  (`topicTop3Migration.ts`).
- **The hover shows Est. traffic too** (Anthony, 10 December 2026: "can we get est traffic for the keywords too"): the visits a month each
  website's keywords in the topic are estimated to bring. Every build had already saved it, so nothing was bought or filled. A website
  that ranks but is estimated under one visit reads "<1".
- **What to do judges who's ahead by Google's top 3**, then by how many keywords they rank for where that's level.
- **Faults fixed:** a page of "letterboxes" was told it never says "box", and a step that names its page also said "on this page".
- **Replayed on More Handles' saved answers, for free:** 58 steps, with "Put your other pages before…" down from 26 to 5. 34 tracked
  pages haven't been read yet, so those steps say only what to check. The next paid update reads them.
- **Size:** 34,000 keywords sort in 2 seconds and 64,000 in 4. Content gap against 25 tracked websites of 10,000 keywords each stays
  inside one read (`trackedListsLoad.test.ts`). A page's own screen looks up the same searches for every website, as many as fit.
- **Not done:** the fuller lists haven't been bought, and More Handles' saved steps are still those of its first run.

## Key topics come from the website and the client (10 December 2026, built on dev, both paid tests run)

Anthony rejected Ronins' groups ("other is not a topic") and asked for a page in Settings where a website's users set its key topics. He
then said "Yes, build it", with the nine as Ronins' topics, and "Hakken needs to do the same for us": Hakken finds them itself.

- **The page:** Settings, Your websites, the website, Key topics. Canvas: https://claude.ai/artifact/QBj51VXBzLPsedFFnxFDVC, source in
  `docs/plans/assets/key-topics/`. The box explaining Topical Authority came off ("not good ux").
- **Ronins' nine** are saved on dev word for word (`SUGGESTED` in `main.tsx.txt`). They were put in by hand. `keyTopicsRun:checkFinding`
  is the proof Hakken finds them: it hides the saved topics from the AI and saves nothing.
- **Where topics come from:** the website's own service and product pages, when it's added (Auto Setup), when someone presses Add topics
  from your website, and in the monthly build where it has none. Saved ones are never added to unasked.
- **Sorting:** Jev picks the key topic for each small topic (`insights.key-topic`, off until switched on in Admin, Decisions). What fits
  none is left out. There's no Other. With it off, the groups are made from shared words as before.
- **A change in Settings** sorts the saved keywords again three minutes after the last one, from saved figures. What to do is
  then written again by itself (`topicAdvice.adviseAgain`; Anthony, 10 December 2026: "Yes, build and run it"). The map stays up.
- **Limits and price:** 25 topics a website, 60 letters a name, 300 letters for what it covers, 2 credits a press of either AI button
  (a placeholder until the cost audit).
- **The finding test, 10 December 2026 ($0.046):** Hakken found 11 from 55 pages. Nine match Anthony's, three under longer names
  (Software development, Digital marketing, Digital strategy). It gave Blockchain and Venture studio a topic each, where the nine put
  them in Software and Strategy.
- **The sort, the same day:** 194 of Ronins' 211 small topics went into the nine. 17 are left out: 11 judged outside the business before
  and 6 that fit none. `insights.key-topic` is now on for every company on dev. Odd ones: How to book flight ticket online in Mobile
  apps, External stakeholders in Strategy, Work out roi and Disrupting business in AI.
- **Topics' first two boxes count the key topics** (Anthony, 10 December 2026: "the hero boxes need to reflect the top level topics on
  this page, not the sub topics"), and narrow the list of groups below. The eye counts the same. Other is never counted.
- **What to do for the nine, the same day:** written in 33 seconds for $0.037, against $1.19 when the AI wrote it. A search asking a
  price is no longer called a service ("If you offer "charges for website maintenance""). `fromSaved` words the steps again free.
  Half the steps say to get more links, which is thin: four topics have nothing else.
- **Not exact yet:** the left-out line says all 17 "aren't about your business", when 6 only fit no key topic. A map not yet sorted into
  key topics still has its old groups under the boxes' "Key topics".
- **Still open:** Topical Authority calls these "groups" and the smaller ones inside them "topics". One name is needed.

## Ask Hakken writes What to do (10 December 2026, built, on Ronins' pages on dev and connected to the report)

Anthony: "ask hakken needs to write the what to do section" for the Topical Authority pages, and of the specialist trained on the wiki,
why have "specialist agents with knowledge" if we don't use them. No more rules go into the steps worded by code.

- **It starts from the key topic's own list** ("Online shops, Shopify and WooCommerce"), never from Google's small topics.
- **The Topical Authority specialist** matches each thing on the list to the website's page and the best tracked page, from addresses code
  gives it. It reads both whole with the wiki and says what theirs covers and ours doesn't, and which pages the website hasn't got. Jev
  checks each point on both pages. Under 0.5 counts as missing from ours.
- **The Head of Strategy writes the steps for Ask Hakken.** Code gives every figure. It sends back a made-up number, search or page, a
  step that doesn't name your page, or a reading age over 12 (trade words and searches aside).
- **A new page needs searches behind it:** a tracked page with 100 searches a month in the top 10, and one search of 50 or more that's
  really about the subject. Three new pages a topic at most, four points a page at most.
- **Connected:** the monthly build and the rewrite after a change to key topics both hand to `topicTeamAdvice.teamStep`, a topic a step,
  shown together at the end. After a change, only the topics that changed are written. A topic that fails is tried three times, ten
  minutes apart, from its saved answers. Then its page says it wasn't written and the rest go on.
- **Cost:** 15 to 36 cents a topic, 45 at most (`TOPIC_MOST_USD`), so about $2.60 a full report for nine topics. Nothing is charged to a
  client for it yet.
- **Spent on 10 December:** $0.28 on Web design's first try, then $2.89 on the nine, with Ecommerce written twice.
- **Put right by hand on Ronins:** the nine were written before the last rules, so five thin new pages were taken out and one fact was
  swapped. The teamStep path has run in tests only, never as a paid run.
- **A website with no key topics** still has its steps worded in code (`topicAdviceRun.adviseStep`, `topicSteps.ts`).
- **Still open:** a key topic with no steps shows "We didn't find a page on your website that clearly fits", which isn't always why. The
  specialist's Instructions page still says its fixed rules cover "how a topic is mapped", which they no longer do.

### Why you're behind (10 December 2026, built, one paid run on Web design, not on the pages)

Asked "is the advice good", the 31 steps were read again and given 6 out of 10: they listed what other pages have and never said why
Ronins is behind. Anthony: "Yes, fix it", for Web design only, then old and new side by side before the other eight.

- **Evidence from code, for each page compared** (`evidenceFor`): how many of theirs it ranks for, the word that divides those from the
  rest ("london"), another of its pages ranking instead, Domain rank and linking websites for both, the websites and own pages linking
  to it, and what its home page is about. The specialist says why from that, "most likely", and the one change that answers it.
- **A new page is the kind that ranks** (`kindOfPage`): a list of examples, a guide or a page that sells.
- **No "if you offer":** Jev checks the website's own words show it does the service, or the point goes.
- **The most searched first.** Three points a page at most, down from four.
- **The run, $0.385:** it found that /web-design-london/ ranks for 39 of 67 keywords with "london" and 17 of 108 without it. The home page
  evidence, own links and naming five new pages to keep three came after that run, so no advice has used them yet.
- **Found by hand:** 303 websites link to the home page, headed "AI consultancy in London and Surrey". Five link to /web-design-london/.
- **Not known:** links to one page of a tracked website, as links are only collected for the client's own. So "few links" is never proof.
- **Still open:** ten of the 31 steps ask for prices. Nothing yet says a thing once for the whole website, or puts the nine topics in order.

**Replaced, 10 December 2026:** how What to do is written now follows `what-to-do-brief-2026-12-10.md` and `what-to-do-plan-2026-12-10.md`. The home
page evidence above goes against point 1 of the brief, so it comes out in stage 3.
