# Topical Authority for cents (8 December 2026)

Anthony, 8 December 2026, on learning one rebuild of Ronins' Topical Authority cost $18.16 of AI: "nobody will buy my
SaaS at that price", "we need to make this in code with rules, we can use Jev if we need decisions", "don't we pass in
the data in the same way as we do to the eye and get it back for cents", then, of the agent's Reading room knowledge,
"that's important" and "yes i agree with this, add this to the plan".

Status: **built overnight 8–9 December 2026 (local commits 3e10b9c0, a1ff3485), tried once on Ronins, not
accepted.** The monthly rebuild stays paused. What the try found is at the end, under "Built and tried".

## What it costs today

One rebuild, for one website, once a month. Ronins' rebuild of 8 December 2026 (build `ys807r61…`, 2 hours 40
minutes, 2,933 keywords, 209 topics, 10 measured in full) cost $18.16:

| Step | What it does | Done by | Cost |
|---|---|---|---|
| Sort | Puts every keyword into a topic and a group | AI | $0.26 |
| Map | Splits each of the 10 measured topics into subtopics | AI | $2.80 |
| Read | Reads your pages and the tracked websites' pages | Code | Free |
| Measure | Scores the seven parts: Coverage, Page one, Depth, Proof, Links in, Up to date and AI Overviews | Code | Free |
| Advise | Writes What to do for each topic | AI | $5.60 |
| Brief | Writes what each page you need should cover | AI | $9.20 |
| Plainer words | Rewrites the AI's words more simply | AI | $0.10 |

Each map, advice and brief call reads every Reading room article tagged Topical Authority afresh, however many there
are. Together they come close to the 150,000-character limit on what it reads at once (`KNOWLEDGE_CHARS`,
`convex/utils/topicalAuthority.ts`). Web design agency's What to do call sent about 49,000 tokens, of which about
6,000 were Ronins' figures and the rest the articles. They're sent around 30 times a rebuild.

A brief whose lines read over age 12 is asked again, up to 3 times, with the articles sent each time: Web design
agency's briefs took 3 tries at about 60 cents each (run `kn733e28…`, 110,000 to 118,000 tokens a try).

It runs by itself after each company's monthly collection, for every website the company owns, while Insights is on.
At today's cost that's about $18 a website a month.

## Paused: the monthly rebuild (done 8 December 2026, his "pause and plan")

The monthly collection no longer starts a rebuild: `topicMap.afterCompanyCollection` is out of the list a collection
runs after it ends (`convex/seoCollectionQueue.ts`). The pages keep December's figures. The eye on its pages still
works. The change isn't committed, and its tests were stopped before they finished: run them before it's committed.

## Agreed: the Reading room knowledge is kept, learnt once

The agent's knowledge of topical authority comes from the Reading room's Topical Authority articles, and that stays:
an article he adds there still teaches it, with no code change.

- **Learnt once, through the global wiki.** Agreed (his "yes i prefer that i think", then "i prefer this route"), in
  place of a method sheet of its own.
  The Reading room could hold many articles on topical authority, and he wants only a selection to teach the agents:
  - A tick box, **Teaches the agents**, on the article's own edit page in Admin's Reading room content. Not a button:
    a tick box shows at a glance whether an article is in or out.
  - Ticked, the article is copied into the global wiki, whose distiller turns it into short pages, a little AI once
    an article. Edited, the wiki reads it again. Unticked or deleted, the wiki drops what it learnt from it.
  - The wiki's nightly staff keep those pages checked: contradictions between articles, freshness and links.
  - The article list gets a Show filter: Teaches the agents, and Doesn't.
  - The Topical Authority agent's page in Admin lists the articles it learns from, each opening the article.
  - The global wiki is the platform's own (global-wiki-plan.md, delivered 16 August 2026), in Admin under AI →
    Knowledge (`/admin/ai/knowledge`): knowledge true for every company. A document there with no company is read
    by itself (`knowledge.ts`, `wikiDistillActions.distilNewDocument`). Global imports are review-first: he sees
    what it learnt from an article and approves it before anything is written.
  - Still to check: how a Reading room article becomes one of the global wiki's documents.
  - One tick teaches the whole app, not only this agent (his "that makes it quite powerful then"): Ask Hakken reads
    the wiki for every question, the company's own wiki first and the global one filling the gaps, never overruling
    it (`wikiActions.selectWikiContextForQuery`, `assistantKnowledge.ts`). Read in the code, not yet seen: one real
    Ask Hakken question, a few cents, proves it once an article is in. A bad article teaches everything too, which
    is why each one's review is approved before any agent uses it.
- **The rules follow the method.** The seven parts already scored come from it, and code applies them to every topic
  for nothing.
- **The writer reads the wiki's short pages, never the articles in full.** Every write-up gets those pages and the
  facts code found. It still writes as a topical authority specialist. A retry for reading age resends only the lines
  at fault. The page briefs may also get the ticked articles in full, cached, where the wording matters most (still to
  agree).

## The rest, all agreed (8 December 2026)

1. **A target cost.** Agreed (his "ok i agree with you"): no more than $1 a website a month, aiming for about 50 cents.
   Everything but the briefs is about 20 cents. Briefs written fresh for all 10 topics are about $1 to $1.50, and
   from the second month only topics whose figures moved are written again. Estimates: measured on Ronins first.
2. **Sort by rules and Jev.** Agreed (his "both"). Keywords that rank on the same pages, and keywords that share
   their main words, go together: how SEO tools group keywords, and the same answer each month where today's AI
   sort shifts a little. Jev answers only the doubtful ones, a few hundred at most and never all 2,933: is it a brand
   search, is it about what the business sells, which of two topics it belongs to.
3. **Subtopics by the same rules**, inside each topic. Agreed with 2. Free.
4. **What to do works like the eye.** Code finds the facts for each topic: the parts it's furthest behind on, the
   keywords missed and the searches they hold, who leads, and which pages are missing. A writer turns that short list
   into the steps, and the eye's checker holds every number to the saved figure. About a cent a topic.
   - Agreed (his "ok i agree with you"): a topic's page has advice in two places, the eye in the top bar and the What
     to do box on the page. The What to do box stays, the fuller saved advice, and the eye points at it rather than
     repeat it.
5. **Page briefs, written once a month and kept.** Agreed (his "once per report that is then cached"). Code builds
   the outline: the keywords to cover, Google's questions and the headings on the tracked websites' pages. The writer
   adds the words, in the agreed shape: 4 to 6 steps, each opening to 2 to 4 paragraphs
   (topical-authority-agent-2026-12-06.md). Written when the topic is rebuilt and shown to everyone who opens it until
   the next month. A topic whose figures didn't move keeps last month's briefs.
6. **Plainer words goes.** The rules' own words are written plainly from the start, and the writer writes at reading
   age 12 first time.

## How quality is proved before anything replaces anything

Built beside today's way, never over it. The new way runs on Ronins' saved December figures and is shown beside
today's advice and briefs, topic by topic, for him to judge. The rule steps cost nothing to run. The write-ups cost
cents, said before they run. Today's way stays until he says the new one is as good.

## Not changing

- The figures: every figure still comes from what Visibility, Search Console and the site audit saved. Nothing is
  bought.
- The screens: Topics, Every topic, a group, a topic and Your pages keep their look.
- The seven parts and how they're scored.

## Built and tried (night of 8–9 December 2026)

Built on his "ok build it", with $3 to spend on real runs. Nothing is pushed.

**Built:**

- A "Teaches the agents" tick on Reading room articles. A ticked article goes to the global wiki. Each agent's menu
  has an Articles page listing them. The 5 Topical Authority articles are ticked.
- **Changed 9 December 2026: the tick is the approval.** Anthony: "if we click the article to be added to wiki we
  dont need a second step". A ticked article is learnt once it's read, with no review in AI → Knowledge. The 5
  articles filed for review the night before were approved in place (`knowledgeTeaching.learnWaitingInternal`).
  This replaces "review-first" above for ticked articles only; other global imports still wait for review.
- Sorting, names, groups and subtopics by rules. Jev places doubtful keywords and checks every placed keyword is about
  the business (`seo.keyword-intent`, and the new `insights.keyword-topic`, switched on in dev for the try).
- Depth counted in code from each main page's headings and words.
- What to do and the briefs written the eye's way, from a short list and the wiki's pages. Only lines at fault are asked
  again. The plainer-words step is gone.

**What the Ronins try cost (real, from the run logs):**

| Part | Cost |
|---|---|
| Jev: 2,669 questions (189 doubts and 2,480 checks) | $0.08 |
| What to do, 10 topics | about $1.95, 13 to 26 cents a topic |
| Briefs, 3 topics before the stop | 21 cents for 2 briefs, 38 cents for 3 |
| The night in all | $2.98 of AI and $0.09 of Jev: $3.07 |

The stop came at $2.46, but a brief already being written finished its asks after it. A stopped build should stop its
step's own asks too; it doesn't yet.

Each What to do ask now sends about 7,000 tokens, against 49,000. Output is 6,000 to 8,600 tokens, most of it the model
thinking, and Neon thinks no less than Low. So a fresh website (10 topics' advice and about 25 briefs) would be about
$4.50, against $18.16. A month where most topics carry on costs far less. $1 isn't reached on a fresh month.

**What the try found on quality:**

- The writing reads as December's did, in the same plain style.
- The rules' maps are coarser. Web design got 3 pages against December's 8, with /web-design-london/ as the main page
  for 315 keywords where December chose /custom-web-design-agency/, and a new address /web-design-softwares/.
- Names are blunter, and 72 of 215 topics fall in Other, against December's 11 named groups.
- Jev took out clear cases (architecture searches) but wasn't sure of most. "App land", "Architects building" and a
  game engine topic stayed in.

**For him to decide:** whether the map, names and groups come back to the AI once per topic, carried on by rules after;
whether briefs are written only when a page's brief is opened; and whether the writer uses a cheaper model.

## Decided on 9 December 2026: groups are the main topics, and no subtopics

Anthony, of the topic map: "i find this map very useful if we dropped the 3rd level". Then: "i think we delete the sub
sub topics altogether and only create what to do for the main topics pages leaving the report shorter and we can go
into more detail". Asked whether the main topics are the groups (Web design) or the topics (Web design agency), he
answered "a", the groups, and "we need to update the canvas only to show the pages we are displaying too".

What that means:

- **No subtopics anywhere.** The map, a topic's page, its keywords, its pages, its questions and its AI Overviews lose
  them. So do the two parts of topical authority that count them, Coverage and Depth. The subtopic pages and their
  grid go.
- **What to do is written for each group**, such as Web design, on the group's page: two lines on where it stands,
  then the three steps worth most. Each step names a topic and the one page for it.
- **Every topic is one page.** A topic's own page carries the brief for that page, written when the page is first
  opened (built 9 December, uncommitted then: `convex/topicBriefAsk.ts`).
- **Already done the same day:** the map shows groups and topics only (`MindMap.tsx`), and the map's subtopic read is
  gone (`topicMapScreens.ts`).
- **The canvas comes first.** The Topics canvas shows only the pages we'll display, for him to agree before the build
  goes on.

## Built on 9 December 2026: only what the business sells gets advice

The rebuild that day cost $1.25 of AI and 8 cents of Jev ($1.34 in all), and its advice passed every check of figures
and style. Read whole, some of it wasn't fit for a client: steps for "App land" (a tracked website's client project),
"What is ChatGPT" and "Architects building". Other was the biggest group, with 69 of the 211 topics. Anthony: "Fix it".

- **Jev judges each topic whole** (`insights.topic-fit`, `convex/utils/topicFit.ts`): its 8 most searched keywords and
  up to 4 pages that rank for it. Before, it saw one keyword at a time and never the pages. On the 211 topics it found
  93 the business sells, 61 people read about and 11 nothing to do with it, and wasn't sure of 46. That cost under
  1 cent.
- **What each answer does.** Sold: it can get a step. Read about, or not sure: it stays on the pages and in the
  figures, with no step. Nothing to do with it: left out, and counted with the topics the screens say are left out.
  With the Decision off, every topic counts, as before. It starts off, and is on in dev.
- **Other gets no What to do**, and its page says why. So does a group where nothing it misses is sold.
- **A step is for a topic missing at least 100 searches a month**, unless none in the group misses that many.
- **The writer is given the 6 searches missed most in each picked topic**, and told it's the only advice on the topic.
  It may quote only a search it was given.
- **A topic is named by a search its others resemble**, so a company's name no longer names a topic (Lightwork AI).
- **Google's top 20 is no longer bought for topics' keywords** (`topicResults.ts`). Only the removed topic pages read
  it. It was planned for up to 10 topics' keywords a month, about $0.0018 each: 1,181 keywords for Ronins, about $2.
- Old links to a topic's page open Topical Authority. The canvas shows only the pages that are built.

**The Ronins run that evening** cost $1.38: $1.29 of AI for 12 groups (6 to 19 cents each) and 9 cents of Jev. Every
group's advice was read whole: 25 steps, all things an agency like Ronins sells. "Mobile technology" is the weakest.

- Jev left out 11 topics, App land and Delia online among them. Other is still the biggest group, with 59 topics.
- Two of Application's steps were marked as too hard to read, at 15 and 17. The measure was wrong: an address at the end
  of a sentence took its full stop with it, so two sentences counted as one, and quoted searches counted as the writer's
  words. Both are fixed (`writingRules.ts`, `scripts/reading-age.mjs`, `topicalAuthority.lineFaults`). Measured again
  with no addresses or quotes, the two read at 12.1 and 11.5.
- Design's advice, written before its instructions were corrected, says its topics come first as the website has pages
  for them. They come first on missed searches. It's put right the next time Design is written.

## Tried on a shop: More Handles (9 December 2026)

One build, on Anthony's "Build it". $1.25: $1.11 of AI for 12 groups and 14 cents of Jev. 8,898 keywords, 1,161 topics, 13
groups, 32 steps, no restarts. All 32 steps were read. The screens weren't seen: Insights is off for Period House Group.

Faults found, none fixed yet:

1. **"Make a new page" when the page exists.** The writer is given only the page that ranks for a topic, never the
   website's other pages. 22 of the 32 steps ask for a new page. At least two exist: brass door knobs
   (`/door-knobs/mortice-door-knobs/brass-door-knobs.html`) and screws (`/hardware/screws.html`). Ronins has it too: a
   new page for Software development agency, beside `/bespoke-software-development-company/`. `holdPages` holds the
   pages, though one of More Handles' two sitemap files is too large to read, so its list isn't whole.
2. **What the business sells is judged wrong for a shop.** 37 of the 164 topics left out have More Handles' own pages
   ranking, wood filler (28 keywords) and Osmo oil (24) among them. Jev wasn't sure of Hinges, Door hinges, Door lock or
   Locks, so none could get a step.
3. **Other holds 487 topics**, 227 of them things the shop sells, and gets no What to do.
4. "Light for cupboard" was sent to a brass handles page, and its step says to leave the searches out.
