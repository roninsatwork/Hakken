# Helpful content shows the whole article, 2026-12-06

**Status, 2026-12-06:** built on `dev` on Anthony's "Go". Not committed.

## What Anthony said

He opened Neil Patel's "Topical Authority" article in Reading room → Helpful
content and found six sentences where a 26-minute article should be:
"what the fuck can users learn from this … why would i spend time researching
good articles only to show this".

The page was built on IH1 of
[insights-helpful-content-plan.md](insights-helpful-content-plan.md):
"Readers see a Helpful content article, never its words". Anthony never set
that rule. On 2026-10-06 he said "yes i agree lets avoid copyright and open
the article for them to read". The plan's writer turned that into "never its
words", and the summary writer was told to write "two or three sentences".
Neither was put to him as a choice.

Then, in order:

- "i dont want this rule - i want to show the proper article so users can
  learn - we have a credit to the article and the author"
- Told once that a credit is not permission to republish: "Hakken promotes
  these influencers - its good advertising for them - hakken is not claiming
  their work as ours if we credit and push users to them". His decision.
- "Lets call that short summary TL;DR"
- "Go"
- Seeing Barry Schwartz's article with his bio and a big picture: "i dont want
  to show the article as it was on their site, this is ours - we need to
  reformat it", then "i only want the text of the article and for it to be
  formatted nicely we will [want] stuff that is not the article removed".
- Of an embedded X post's Follow, View on X and Reply lines: "most of this is
  a good example of what we dont need - we can remove this on ingestion if we
  need but we need good clean articles only displayed".

## What changed

| | |
|---|---|
| W1 | **An article's own page shows the whole article.** Top to bottom: **TL;DR** (Hakken's summary), What it means for you, the credit (Written by the author, Published, length, language, topic, Read it on the site), the whole article under a rule, Ask Hakken about this, More on its topic. Supersedes IH1, and L7 of [content-library-plan.md](content-library-plan.md) for Reading room. |
| W2 | **The article stays in the language it was written in.** Other people's words are never translated. The TL;DR and What it means for you still are. |
| W3 | **Only the article's text, in Hakken's layout.** No pictures. A link shows as its words. A heading is never also bold. Lines left with nothing to read go (`readerArticleText`, on the server). The stored copy keeps its links for the admin and Ask Hakken. Headings a step up from the words, room between parts, lists the colour of paragraphs. |
| W4 | **Only the article is kept.** Firecrawl's "main content" still kept Neil Patel's menu (18,000 characters) and Ahrefs' cookie notice (12,000). After every read (Read the page, and a News story ticked into Knowledge) the News Collector's model is shown the page as numbered lines and names the article's first and last lines, and the lines inside it that aren't the author's article: embedded X and YouTube posts with their buttons, adverts, sign-up boxes, "Filed under" tags, author boxes, a table of contents (`keepArticleInternal`). The rest goes. A reply that isn't two lines of the page, or keeps under 120 words, keeps the page whole. Its cost goes on the News Collector, as the summaries' does. Words pasted by hand are never touched. |
| W5 | **The articles already saved were kept to the article once** (`keepSavedArticlesInternal`, run by hand), with no new Firecrawl reads. Their TL;DR and What it means were not written again. Write again in Admin does it per article. |
| W6 | **Lists never carry the article.** Front pages, topics and More on lists read `readerValidator`, without the words. Only `getForReader` reads them. |
| W7 | **Front pages are unchanged.** Helpful content's lead and News's still show the summary, what it means, the facts and the two links. |

The approved look of board "Article" (`look/Article.txt`) was updated in the
same change from his approval in chat. The board itself was not redrawn.
