# Page meaning scores, 2026-12-18

**Status: on hold, 2026-12-18.** Anthony: "lets prioritise the Surfer SEO
feature as a seperate plan i thib nca keep the other =one taht we can refer
back - mark the first one hokd". Kept to refer back to. The page editor plan
([page-editor-plan-2026-12-18.md](page-editor-plan-2026-12-18.md)) comes first; if it builds the on-demand
page reader, this plan uses that reader as it is.

Draft, not agreed. Nothing built.

**Found later the same day:** Hakken already reads pages on demand.
Topical Maps' reader (`topicAdviceRun.readPage`, Firecrawl, main content
only) keeps a page's whole text, headings and links in `topicPageReads`,
once a month per address, shared by every company. Anthony's words of
6 December set that. So "read and throw away" may not be needed: the
meaning numbers can be made from words already kept. Part 1 and part 5
(the link map) shrink if this plan comes back. Kept outside the repo while
another profile works on Hakken. It moves to `docs/plans/active/` once that
work is in and he says so.

## What Anthony said

He shared a post about a content audit that scores how alike a website's
pages are in meaning. He asked whether it's "a valuabel addition to haken and
cstomer woudl get benefits from it". The answer given: yes, ranked medium, as a
way to sharpen parts Hakken already has, not a new section.

## The idea in one line

Turn each page into numbers that stand for its meaning. Pages with close
numbers say the same thing. Google reads pages this way, so Hakken can see a
website the way Google does.

## What Hakken has today

| Part | What it does now | What meaning scores add |
|---|---|---|
| Cannibalisation (Search Console and Insights) | Finds pages Google showed for the same keywords | Spots a clash the week a new page goes live, before Search Console has any clicks |
| Fan-out page judge (`fanOutPageJudge.ts`) | Offers a model the pages that share the most words with a search | Offers pages close in meaning, so a page that answers in other words isn't missed |
| Topical Authority | Compares topic coverage with tracked websites | Shows which pages belong to which topic by meaning, not by keyword |
| Site crawl (`siteCrawlDetail.ts`) | Keeps each page's link counts and broken links | Could keep who links to whom, so a broken topic group shows |
| Reading room and wiki | Already turned into meaning numbers (`text-embedding-005`) | Same model, same code (`knowledgeActions.ts`) |

## The rule it bends: no page text

Hakken keeps no page text from a client's website (`user-sites-plan.md`,
"No page text"; `siteCrawlDetail.ts`, "Never the page's words"). Meaning
numbers can't be made without reading the words.

**The proposal:** read a page's main text once, turn it into numbers, throw
the text away. Keep only the numbers. No text is stored and none is shown.

**Agreed, 2026-12-18.** Anthony: "Read and throw away". The "No page text"
rule stays for everything else: no page's words are stored or shown, and
only the meaning numbers are kept.

## The parts

| # | Part | Man-days |
|---|---|---|
| 1 | Read each page's main text when the site crawl runs, make its numbers, keep only the numbers | 2 |
| 2 | Keep the numbers per page, made again only when a page changes | 1 |
| 3 | Cannibalisation: each pair gets "how alike", and a new pair shows before Search Console has data | 2 |
| 4 | Fan-out page judge offers pages by meaning as well as shared words | 1.5 |
| 5 | Keep who links to whom from the crawl (new data, needs his yes) | 2 |
| 6 | The eye reads it, so its advice can say why two pages clash | 1 |
| 7 | Test on ronins.co.uk and check every figure against Search Console | 1 |
| | **Total** | **about 10.5** |

## What a client sees

Nothing new on screen except a "how alike" figure on Cannibalisation pairs.
No advice on the page. The eye says what to do when pressed, as now.

Example: Ronins publishes an "AI consultancy" page beside "AI agency". The
two are 90% alike. Cannibalisation lists the pair that week. Pressing the eye
explains the clash and suggests a merge or a rewrite. Once Search Console has
data, it shows whether Google really swaps them.

## Every limit

| Limit | Value | Why |
|---|---|---|
| Pages read a website | The crawl's own, 1,000 today | Uses what the crawl already reads |
| Alike enough to list | To be set from ronins.co.uk's test, put to Anthony first | No number is chosen before the test |
| Text kept | None | The "No page text" rule |

## On demand, not every page (2026-12-18)

Anthony: "i think on demnd as more handles has 10,000 pages and we wont be
lookat ing at those so to scrape those at once is a waste of proessign ,
storegea dn cost". Part 1 no longer reads every page at each crawl. Which
pages get meaning numbers is waiting on his answer (see the questions).

## What it costs

The model is the one the Reading room already uses. A page is about a tenth
of a penny or less. A 1,000-page website should be well under £1 a crawl.
This is an estimate. Part 7 measures it on ronins.co.uk, and the real figure
is put to Anthony before any other website is done.

## Never a meaning score alone

Two pages close in meaning can still serve different buyers. Hakken never
says "merge" on the score alone. Search Console's swaps, and Google
Analytics' visits and conversions for each page, decide it.

## Questions waiting on Anthony

1. ~~**Page text.**~~ Answered 2026-12-18: "Read and throw away".
2. **Link map.** Today the crawl keeps how many links each page has. With a
   yes, it also keeps which page links to which, for every page. Reply "keep
   the link map" or "counts only".
3. **Go.** Nothing is built until he says go, and not while the other profile
   is working.
