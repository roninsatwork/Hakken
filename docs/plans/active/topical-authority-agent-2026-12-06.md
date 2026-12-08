# Topical Authority agent (6 December 2026)

Anthony, 6 December 2026: "its obvious that you dont underadn topical authorirty adn we need to train a special
topical authoriry agent", then "Go" to the proposal below, then "i want th eagent to use thte topical authority
topuic in teh reading room for its knwlefge so. can keep addinig to ut".

## What was agreed

- A new agent, **Insights: Topical Authority specialist**, in Admin → Agents, one of the Insights team.
- Its instructions were written from the Reading room's Topical Authority articles (Ahrefs, Neil Patel, Kasra Dash
  and our own transcript on mapping a topic). He can change them on its Instructions page.
- **Each run reads every article in the Reading room's Topical Authority topic**: ours once published, the web's
  once shown to readers, through the same lists the Reading room reads. An article he adds there teaches its next
  run, with no code change.
- It works only from figures Hakken already saves: the topic's keywords, where the website and each tracked website
  rank and with which page (Visibility), Search Console and the site audit.
- It writes a topic's **What to do** and **The pages you need**.
- **It writes each page's brief too** (Anthony, 6 December 2026: "the paragrapsh are still not there in teh what to do m
  why is that when i have aksed for that many times", then "its a stadnadrad componet we can re-use we need to fux it
  across everything"). Every page of the plan and every subtopic left out gets its own What to do: 4 to 6 steps, each
  opening to 2 to 4 paragraphs. Every What to do is the one shared part, the steps list, and the specialist writes all of
  them. He agreed the cost of the first briefs run before it ran.
- The first run is ronins.co.uk's App development. Its advice replaces mine on the Topics canvas
  (NFUhpLYKXnWURApE3qo2zs) for him to judge. The cost is said before it runs.
- No client screen changes.
- Checking what Google's first page shows for a search (intent) needs a new fetch: ask him first.

## How it works

The code is `convex/utils/topicalAuthority.ts` (the rules, figures and prompts, tested in
`topicalAuthority.test.ts`), `convex/topicalAuthority.ts` (what it reads, its run) and
`convex/topicalAuthorityRun.ts` (`writeTopicAdvice`).

1. **It reads the Reading room's Topical Authority articles**, each from its title to where the page's tail starts,
   so a cookie banner or "related posts" never goes in. It reads up to 40,000 characters of an article and 150,000 in
   all, about 25 long articles. The run's log names any article cut short or left out, so the limit is never hidden.
2. **It maps the topic.** Every keyword goes in one subtopic, each subtopic gets a page (the main page, a page the
   website has, a new page, another subtopic's page, or left out), with why, set against the tracked website's page.
   Code checks the map and asks again with what broke a rule, twice at most.
3. **Code works out the figures** from the map: each page's keywords, searches, what the website misses, what Search
   Console has it 4th to 15th for, and the tracked website's page it is set against. The order of the pages comes
   from the searches the website misses (High from 2,000 a month, Medium from 500).
4. **It writes the advice**: where the website stands, 5 to 12 steps with 2 to 4 paragraphs each, and each page's
   target keyword. Every figure is named by its key and filled in by code, so it can't make one up. Every paragraph is
   checked for reading age 12, 4 to 6 sentences and the writing rules, and asked again with its faults.

5. **It writes each page's brief** (`writeTopicBriefs`, its own run, from a finished advice run's answer). Every brief
   is asked for in one answer: each page of the plan, most at stake first, then each subtopic left out. A new page's
   brief starts with whether to make it at all. A page the website has starts with what the page is for and what it needs.
   A subtopic left out says why, what would make a page right and what to do meanwhile. Each brief is handed its page,
   its keywords, its figures and what the topic's advice says about it, and must agree with that advice. Each is checked
   as the advice is, and only the briefs at fault are asked again, so the articles it reads are sent as few times as can
   be. A keyword's searches a month are figures it may name too (`[[k12.searches]]`).

Its spend limit is $3 a run. It takes the Head of Strategy's model, as Admin sets it.

## What it is not yet

- **Topics are not saved in Hakken.** The first run is handed the topic's facts, built from the saved-data exports
  the Topics canvas was drawn from. Working a topic's facts out inside the app comes with the Topics build.
- No screen shows its advice. The run's log keeps it ("The topic's advice").
- It doesn't read Google's first page for a search. That needs a new fetch, which waits for his word.
