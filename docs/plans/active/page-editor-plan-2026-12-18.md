# Page editor: a page against Google's top 10, 2026-12-18

**Status, 2026-12-18:** drawn as a wireframe and liked ("i love this , i
thjkn we have the basis as a good brief"). Not approved to build ("not
yet"). Nothing is built. Committed on `dev` on his "Commit, don't push",
while another profile was working on Hakken. The canvas's board script and
index are in `docs/plans/assets/insights-page-editor/`.

**Progress:** 0% built. Drawn as a wireframe, 7 boards:
https://claude.ai/artifact/XJ1e68HeTHH9XXzdyJSmqh (18 December 2026). About
26.5 man-days for the audit, about 36.5 with the editor.

## What Anthony said

In order, on 18 December 2026:

- Of Surfer SEO's page tools: "lets prioritise the Surfer SEO feature as a
  seperate plan i thib nca keep the other =one taht we can refer back - mark
  the first one hokd and lets cocnetnerte on teh page editor one". The page
  meaning plan is on hold (`page-meaning-plan-2026-12-18.md`).
- Of reading every page up front: "i think on demnd as more handles has
  10,000 pages and we wont be lookat ing at those so to scrape those at once
  is a waste of proessign , storegea dn cost".
- "we cat just use our won data though - we need to benchmark our pages and
  coentne agnsits others - from teh top 10 - is that possible"
- "we need mor ethough - we need to know what they say on their pages, what
  keywrods they use, howa are the y better than ours what content do they
  have that we are missing"
- "we nes to slpit htis isnt h1, h2, h4, etc and body ovopy"
- "we need to look athe eir meta tags too"
- Of the full list of what's captured for a page: "yes this is good please
  write this up"
- "ths belongs in teh insights secton, i think - can you draw the screesn on
  a canvas when your rinfihsed, in our new design system"
- "for the plan we need to wire this into the credits system too, i ssuecpt
  tje research woll cost a bit of money - so we need to think abiotuy that
  once we peform an ahduit etc - we will need to store teh page info and the
  omnces we get from the top 10 - Surfer does nto get all 10, its takes the
  best 5 by analydsisng th page"
- "it would be good to design teh page editor on teh acnvas too - so hakken
  can become a work tool"
- "they wont paste the ai ageny page we load from the URL usign firecrawl or
  sometgb", then "thy can paste its jus tnot the only way"
- Showing two screenshots of Surfer's Content Editor: "this is the interface
  to surfer seo"

## AI never rewrites the page (18 December 2026)

Anthony, of the editor's Rewrite the page button: "i dotn want this - ai
shouds never rewrite teh page". There's no rewrite button and no "audit and
rewrite" choice. People write every word in the editor. Hakken counts,
compares and warns. Advice still comes only from the eye.

## The idea

Pick one page, say ronins.co.uk's "AI agency" page. Hakken takes the page's
top searches from Search Console, reads Google's top 10 for each, reads
Ronins' page, and answers five questions:

1. **What do they say?** Each top 10 page in a few lines, in Hakken's words:
   what it offers, who it's for, what proof it gives.
2. **What words do they use?** The words and phrases the top 10 use, split
   by where they sit (title, description, H1, H2, H3, H4 and below, body
   copy), how many of the 10 use each, and where Ronins' page does.
3. **What searches do they get?** The searches each top 10 page ranks for on
   Google, and which of those Ronins' page doesn't get.
4. **How are they better?** Side by side on depth, proof, prices, FAQ,
   freshness, layout, meta tags, schema, author and links pointing to them.
5. **What is Ronins missing?** Topics, questions, sections and kinds of
   proof most of the top 10 have and Ronins' page doesn't.

What to change is said only by the eye, when it's pressed.

Hakken adds what Surfer can't: Ronins' own impressions, clicks, position,
visits and conversions beside every gap.

**Pages are read on demand.** A page and its top 10 are read when someone
opens it, never every page of a website up front. More Handles has about
10,000 pages, and nobody looks at most of them.

## What Hakken has today

| Need | What exists | File |
|---|---|---|
| Read a page, main text only, on demand | Topical Maps' reader: Firecrawl, menu left out, once a month per address, shared by every company | `topicAdviceRun.readPage`, `topicPageReads` |
| A page's facts | Kept with each read: title, words, headings with levels, links in its words, figures, author, dates, FAQ, the whole text | `topicPageReads`, `utils/topicPages.ts` |
| The searches a client's page is up for | Search Console's saved keywords for each page | `insightsPagesRead.readPageDetail` |
| Google's top 10 | Saved 100 deep, for tracked keywords only | `siteSerpPages` |
| The searches a page ranks for | Saved for the client's website and tracked competitors | `sitePageRanks`, DataForSEO's ranked keywords |
| A screen for one page | Insights → Pages → a page | Insights pages parts |
| The eye | On every Insights page | `insightsAsk.ts` |

**Page words are already allowed.** Topical Maps keeps a page's whole text,
on Anthony's words of 6 December. This plan reads pages the same way.

## What's captured for each page

For the client's page and each top 10 page. "Today" means Topical Maps'
reader keeps it already. "New" means this plan adds it. Every "New" from
Firecrawl is checked against what Firecrawl really gives before it's built.

| Group | What | Where from | Today or new |
|---|---|---|---|
| The page | Address asked for, address it landed on, website | Reader | Today |
| The page | Language | Reader (Firecrawl) | New |
| Meta tags | Title tag | Reader | Today |
| Meta tags | Meta description, robots, canonical | Reader (Firecrawl) | New |
| Meta tags | Open Graph title, description and picture | Reader (Firecrawl) | New |
| Meta tags | Schema types (FAQ, Service, Review, Organization, Breadcrumb, Article, Product) | Reader's structured data | New (today only author, dates and FAQ are read from it) |
| In Google | The title and description Google shows, position for each search | DataForSEO top 10 | New (bought today, not kept) |
| Headings | Every heading with its level, in order | Reader | Today |
| Body copy | The main text, headings taken out | Reader | Today (kept whole, never shown) |
| Body copy | Word count | Reader | Today |
| Body copy | Paragraphs, lists, tables | Counted from the text | New |
| Body copy | Reading age | `scripts/reading-age.mjs`'s measure | New |
| Body copy | Words and phrases, split by title, description, H1, H2, H3, H4 and below, body | Counted from the text | New |
| Proof | Figures readers see ("120 apps", "40%") | Reader | Today |
| Proof | Prices mentioned ("from £5,000") | Counted from the text | New |
| Proof | Case studies, reviews and testimonials | Model, from the text | New |
| Trust | Author named | Reader's structured data | Today |
| Trust | Published and changed dates, years it says it was updated | Reader | Today |
| Questions | Has an FAQ | Reader | Today |
| Questions | The questions it answers | Model, from headings and text | New |
| Topics | The topics it covers | Model, from headings and text | New |
| Pictures and video | Pictures, their alt text, videos | Counted from the text | New |
| Links | Links in its words to the same website, with their words | Reader | Today |
| Links | Links to other websites | Reader (Firecrawl's links) | New |
| Contact | Phone number, email address, a form or booking link | Counted from the text | New |
| Searches | The searches it gets on Google, with volume and position | Saved for tracked websites, DataForSEO for the rest | Part today, part new |
| Strength | Links pointing to it, estimated visits | Saved for tracked websites, DataForSEO for the rest | Part today, part new |
| Client's page only | Impressions, clicks, position, CTR for each search | Search Console | Today |
| Client's page only | Visits, conversions | Google Analytics | Today |
| Client's page only | Speed, size, problems found | Site audit | Today |

A rival's Search Console and Google Analytics are theirs, so the last three
rows exist only for the client's own page.

**Meta keywords are left out.** Google has ignored them for years.

**What a page sets is shown beside what Google shows.** Google often writes
its own title and description in its results.

**Why headings and body copy are split.** A word in a heading counts for
more than the same word in body copy. Say Ronins mentions GDPR only in its
body, while 7 of the top 10 give it a heading. A plain count says Ronins
covers GDPR. The split shows it doesn't stand out.

## A worked example

Stand-in figures for ronins.co.uk's "AI agency" page, to show the shape.
Nothing has been read.

**Words they use** (lean: the word and five columns)

| Word or phrase | Used by | In titles | In headings | In body | Ronins |
|---|---|---|---|---|---|
| AI automation | 9 of 10 | 3 | 7 | 9 | Not used |
| case studies | 8 of 10 | 0 | 8 | 8 | Not used |
| GDPR | 7 of 10 | 0 | 7 | 7 | Body only |

**Meta tags**

| Page | Title | Search in title | Search in description | Schema |
|---|---|---|---|---|
| rival-a.co.uk/ai-agency/ | AI Agency UK \| Chatbots & Automation… | Yes | Yes | Service, FAQ, Review |
| ronins.co.uk/ai-agency/ | AI Agency \| Agent Automation Company… | Yes | No | None |

**What Ronins is missing**

| Topic or question | Covered by | Ronins |
|---|---|---|
| How the work is done, step by step | 8 of 10 | No |
| Data safety and GDPR | 7 of 10 | Body only |
| What it costs | 6 of 10 | No |

Pressing the eye turns it into what to change, such as "Add two case
studies with results and a section on cost."

## The parts

| # | Part | Man-days |
|---|---|---|
| 1 | Pick the page's searches from Search Console's saved list, the most impressions first | 0.5 |
| 2 | Google's top 10 for each: saved if tracked, otherwise bought once a month and shared. Keep the title and description Google shows | 2 |
| 3 | Read the client's page and every top 10 page with Topical Maps' reader | 0.5 |
| 4 | **Meta tags:** keep the description, robots, canonical, Open Graph, schema types and language the reader gets. Check first which ones Firecrawl gives | 1.5 |
| 5 | **What they say:** a short summary of each page, in Hakken's words | 1.5 |
| 6 | **Words they use, split by where they sit:** title, description, H1, H2, H3, H4 and below, body copy. Counted by code, no model. Plus each page's outline beside the client's | 3 |
| 7 | **Searches they get:** each top 10 page's keywords, saved for tracked websites, bought for the rest. The ones the client's page doesn't get | 2 |
| 8 | **How they're better:** a model compares the pages area by area and names the page each finding comes from | 2.5 |
| 9 | **What's missing:** topics, questions, sections and kinds of proof in most of the 10 and not on the client's page | 1 |
| 10 | Wireframe the screens, agree them, then build them | 5 |
| 11 | The eye reads all of it and says what to change | 1 |
| 12 | Data audit sheet rows, then a test on ronins.co.uk and More Handles | 1 |
| | **Total** | **about 22** |

That's the audit. The editor adds to it (question 1). There is no rewrite.

## The screens, to wireframe

Drawn as a wireframe first, in Way 4 from the kit's parts, and agreed
before any figures are gathered. One table a page, lean tables, nothing
hidden. A first guess for the wireframe to settle:

- **Against the top 10**, opened from Insights → Pages → a page. Figure
  boxes: words, topics covered, questions answered, searches the top 10 get
  that you don't. A chart of the page against the top 10's typical figures.
  Each box opens its list.
- **Words they use:** one table. Word, used by, in titles, in headings, in
  body, yours. A `TickSelect` "Where" narrows it to title, description, H1,
  H2, H3, H4 and below or body. A word opens its own page with the full
  split.
- **Meta tags:** one table, a row per page. Page, title, search in title,
  search in description, schema. A row opens that page's screen with every
  tag whole.
- **Outlines:** a top 10 page's headings in order beside the client's, one
  page at a time, picked from a "Page" `Select`.
- **Searches they get:** one table. Search, volume, top 10 pages getting
  it, your position.
- **What you're missing:** one table. Topic or question, how many of 10
  cover it, yours.
- **One page in the top 10:** what it says, its facts beside yours, the
  searches it gets. Its address opens the live page in a new tab.

## Their words

The summaries are in Hakken's words, not copied. Where a few of their words
are shown, such as a title tag, they're marked as theirs
(`data-words="source"`), as Google's words are. A page's whole text is kept
for the model and never shown.

## Every limit

None is chosen yet. Each is put to Anthony with an example before it's
built, and each is a named constant.

| Limit | Suggested | Example |
|---|---|---|
| Searches read for a page | 5 | "AI agency London" and its next 4 by impressions |
| Pages read for each search | Google's top 10 | The 10 Google ranks first for "AI agency London" |
| Searches kept for each top 10 page | 100, the most searched first | The 100 biggest searches the top page gets |
| How often a page is read again | Once a month | As Topical Maps reads now |

## What it costs

Estimates, measured on the ronins.co.uk test before any other website:

- **Reading pages:** up to 51 pages, about 5p. Fewer when the same pages
  rank for several searches, nothing when another company had them read
  this month.
- **Google's top 10:** a fraction of a penny a search, only for searches not
  tracked.
- **Searches each page gets:** about 1p a page for websites nobody tracks,
  up to 50p.
- **The model's reading:** 10p to 30p, depending on the model chosen.

Superseded the same day by "Cost, corrected" below: about 35p to 50p,
as only the best 5 are compared.

## Rules it follows

- **No advice on the page.** The screens show what was found. What to
  change is said only by the eye.
- **Stays inside Insights.** A top 10 page opens its live page in a new
  tab, as Insights keyword pages do.
- **Lean tables, one table a page, nothing hidden.**
- **Wireframe first.** No figures gathered before the screens are agreed.
- **No hidden limits.** Each limit above is a named constant.


## The best 5, credits and the editor (18 December 2026)

**The best 5.** Hakken reads Google's whole top 10 for a search, then
compares the client's page with the 5 most like it, as Surfer does. A list of
agencies (clutch.co), a home page or a page much less alike is left out, and
the top 10 table says why in its Compared column. Every count on every screen
is out of those 5. Picking them means reading all 10 first.

**Credits.** Comparing a page is a new kind of work in the credits system
(Admin's credit prices, `creditPrices`). Before it spends, a yes or no
pop-up says how many credits it uses and how many are left. The pages read,
Google's results and the searches bought are kept for the month, by address,
and shared, so opening it again that month uses none. In the editor, words
and headings are counted by code as someone types and use none. Checking
topics again asks the model, so it uses a few.

**The editor**, so Hakken becomes a tool to work in. It opens the page from
its address with the reader Topical Maps uses. Start from can change to
Pasted text, so someone can paste a page in instead. They edit the title tag,
description, headings and body copy. Words and headings are counted as they
type, and the figures move. Save keeps the draft in Hakken. Copy as HTML
copies it to paste into the website. The website never changes from Hakken.

**Drawn from Hakken's own parts, not Surfer's** (Anthony, 18 December 2026,
of the first editor board: "thi slooks like a copy of siurfer SEO - i am not
were we can directly vopy their UI"). The page sits on the left with a small
formatting bar. The right side keeps the layout first drawn, in Hakken's
parts (Anthony: "why do we have huge heor boxes and why are they not where
htere wre before just in a duffiern ui"): the three score circles at the top, a big Overall between Keywords and
Topics (Anthony: "whre hae my circles gone - i never akse dfor thjem, to be
remove", "oyt them back where they wree", "i never asekd for them to
change"). Under them, three numbered sections: Keywords to
cover, Topics to cover and Warnings, then Words, Headings and Paragraphs
with the range the 5 use. Surfer's word chips are not used. How each score is
worked out goes to him with an example before it's built.

**Warnings** (Anthony, 18 December 2026: "I thnk we need. awarnign secotns
this will tell us if we remove a keywrods that we are already rakning for -
based on our won search comsole data"). The editor's panel lists the keywords
the page gets clicks for in Search Console, read through the same saved list
Insights → Pages reads, that the draft no longer has in its title tag,
headings or body copy. Checked by code as someone types, so it uses no
credits. A warning looks at a keyword's main words, not the exact phrase,
and leaves out place words the website already covers, such as UK on a
.co.uk (Anthony: "is thos mpre abpit not havbing UK on teh page thjan the
firect phrase"). Drawn with clicks in the last 3 months; which keywords count is put
to him.

**Coming back** (Anthony: "cab wr get bac to this screen without refrehign the
SERP data", "Do we need a way to manage a refresh mnanually"). Everything read
is kept for the month, so coming back uses no credits, and Save keeps the
draft. Drawn on his "draw it": "Compared on 18 December 2026" under step 3's
title, a "Compare again" button that opens the same credits pop-up, and a
third Start from choice in the editor, Your saved draft. A progress bar for
the first comparison is suggested too, not yet agreed.

**Still to agree on the editor.** Beside the page, a list shows which words
the 5 use are on the page and which aren't yet. That's close to advice on the
screen, which only the eye gives. "keep the list" or "eye only".

**Cost, corrected.** All 10 pages are read to pick the 5, so reading costs
the same, about 5p. The rest is done only for the 5: buying each page's
searches, about 25p, and the model's comparison, 5p to 15p. Roughly 35p to
50p the first time a page is compared in a month.

**More parts.**

| # | Part | Man-days |
|---|---|---|
| 13 | Pick the 5 most like the page, and say why each other is left out | 1.5 |
| 14 | Credits: the pop-up, a price in Admin's credit prices, charging, keeping each read for the month | 1.5 |
| 15 | The editor: open from the address or paste, edit, count as you type, save drafts, copy as HTML | 8 |
| 16 | Check topics again from the editor, charged in credits | 2 |

The audit is now about 25 man-days (parts 1 to 14), and about 35 with the
editor (parts 15 and 16).

## The boards

https://claude.ai/artifact/XJ1e68HeTHH9XXzdyJSmqh, a wireframe in Way 4 from
the drawing kit, built on the Insights page board for /ai-agency/.

**A page for each competitor, in sections** (Anthony, 18 December 2026: "i
dont like that", of a separate list for each thing, then "I think we need one
detail page per comparion with seciotns", then "A, a page each"). The
separate Words, Searches, Missing and Meta boards came off. Each of the 5 has
one page, with a Page drop-down to move between them:

1. What it says
2. This page against /ai-agency/ (words, headings, questions, pictures, links)
3. Keywords: a row per keyword, a dot for where Google shows it and one for
   /ai-agency/ (the Rank rows part)
4. Meta tags: title tag, description, what Google shows, schema and robots,
   its own beside /ai-agency/'s
5. Topics: the 12 the 5 cover, and which this page and /ai-agency/ cover
6. Its headings, in order: the page's one table

One table a page holds, as he didn't say to stack them. A keyword row opens
Insights' own keyword page.

The boards now:

1. Today's /ai-agency/ page in Insights, with the way in at the top: a cream
   button called Write page content (his name and his ask, 18 December 2026)
2. The pop-up before it spends credits
3. Against Google's top 10
4. The editor, in Hakken's own parts, with scores named Keywords, Topics
   and Overall (his names)
5. A page of the 5, in sections

## Answers of 18 December 2026, later in the day

Anthony, answering the questions in order:

1. **The editor's covered and not-yet lists** (close to advice on screen):
   "we can work on the as the next phase as we may beed a ddicated agent fo
   rthis". Kept on the boards as drawn. Settled in a next phase, which may
   need an agent of its own.
2. **A progress bar**: "yes". Drawn as step 3. The first comparison of a page
   in a month shows a bar and its five steps, each ticked off as it's done
   (Getting Google's top 10, Reading the 10 pages, Picking the 5, Finding
   their keywords, Comparing topics and headings). Each part of the page
   fills in once its step is done, and they can leave the page while it runs.
3. **How the scores are worked out**: "think of somethinbg ,m and we can
   pivot if we need". The starting rule, to change once it's tried on real
   pages:
   - **Keywords**: the keywords at least 3 of the 5 use. Each is worth 2
     points if the page has it in a heading or the title tag, 1 if it's only
     in the body copy and 0 if it's missing. The score is the points out of
     the most possible, as a number out of 100. Say there are 25 such
     keywords. /ai-agency/ has 10 in headings (20 points) and 12 only in its
     body (12 points), and misses 3. That's 32 of 50, so 64.
   - **Topics**: the topics at least 3 of the 5 cover, scored the same way.
     2 points for a heading of its own, 1 for a mention in the body copy.
     Say there are 15 topics. /ai-agency/ has a heading for 4 (8 points) and
     mentions 6 (6 points), and misses 5. That's 14 of 30, so 47.
   - **Overall**: keywords count twice as much as topics. Two thirds of 64
     plus one third of 47 is 58.
   - Words, Headings and Paragraphs are shown at the foot and don't change
     the scores.
4. **Which keywords a warning covers**: "any single word that is inculed in
   rankings for a pjrase what we woudl like a wider tanking for - For
   instance if we remove the word automation - if affects these rankings -
   ai automation agency". A warning shows for any single word the draft takes
   out that's in a keyword the page gets clicks for. Take out "automation"
   and "ai automation agency" is warned about. Each warning names the word,
   how many such keywords hold it and the biggest one, with its position and
   clicks. Words like "and" and "the" never count.
5. **The most a page may cost**: "dotn jknow yryt - maybe $1". $1 a page a
   month for now, not agreed. It's a named constant, and the estimate of 35p
   to 50p sits under it.
6. **Go**: "not yet". Nothing is built.

## The target keyword starts the research (18 December 2026)

Anthony: "i thnk we are missing the rarget keyword ort write the pge against
which sets off the research and the kwywrod analysis". Write page content now
opens a page of its own, not a pop-up, as it has a field (pop-ups are only
for a yes or a no). It's step 2 on the canvas.

- **Target keyword**: one box, filled with the page's top keyword by
  impressions (ai agency). Clicking it opens a list of the page's keywords,
  the most impressions first, each with its impressions. They pick one, or
  type their own and press Enter (Anthony: "HOW DO WE SELECT TEH TARGET
  KEYWROD to kick off this phrase", drawn with the list open).
- **Keywords this page gets**: Search Console's keywords for the page, the
  last 3 months, read through the same saved list Insights → Pages reads.
  They tick up to 4 more to research with the target. The target is ticked
  and can't be unticked.
- **Start the research** opens the credits pop-up, which names the keywords:
  "It researches ai agency and 3 more keywords."
- The results' drop-down is now Keyword, starting on the target. It moves
  between the keywords ticked.

This replaces "the page's top 5 searches, picked by impressions": the person
chooses. A new limit, a named constant: **keywords researched at once, 1
target and up to 4 more**, as each costs Google's top 10 and its pages.

A new part: **2b. The target keyword page**, about 1.5 man-days. The audit is
now about 26.5 man-days, and about 36.5 with the editor.

## Questions waiting on Anthony

1. **The editor's covered and not-yet lists**: in the next phase.
2. **Audit alone, or with the editor**: the boards he liked include the
   editor. About 26.5 man-days without it, about 36.5 with it. To confirm at go.
3. **The most a page may cost**: $1 for now, to settle.
4. **Go**: not yet.
