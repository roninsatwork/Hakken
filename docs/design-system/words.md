# Words

How Hakken sounds. The look and the words are one system: a screen in the new look with words in the wrong voice isn't done. This page sets out the voice, the reading age and the style, and how words sit in each part. The full rules, with their history, are in `docs/developer/writing-guide.md`. When the two differ, the writing guide wins.

## The voice

Every word reads the way a helpful person would say it out loud. Short, plain and friendly.

- **Talk about people and Google.** "Google only knows the age for 12 of the 40 visits." "Nobody in the last 30 minutes."
- **Hakken never talks about itself.** No "Hakken found", no "we noticed". The redone screens never say Hakken.
- **Talk to a shop owner, not an analyst.** Clients aren't SEO experts. One answer, said simply, beats a full report.
- **Say what happened, not how it was counted.** "Half your sales come from 149 products." Never "the products that make half the products' revenue."
- **Advice never sits on a screen.** A screen shows figures, charts and what was found. What to do next is only said when someone presses the eye.

## Reading age 12

Hakken's reading age is 12. Every line and every paragraph is 12 or under. It's Hakken's own rule, not one person's (Anthony, 6 December 2026: "hakken's standard is 12 years old this is not mine, this is hakken's").

- **Measure it, never judge it by feel.** `scripts/reading-age.mjs` gives a line's reading age. The redone screens average about 8.
- **14 is only where the checks stop a line.** It's never the aim.
- **A low score isn't proof.** A line can score 9 and still lean on "crawled" and "indexed". Read it aloud too.

How to bring a line down: cut it in two, swap a long word for a short one, and take out what the reader doesn't need.

| Before | After |
|---|---|
| Each product's revenue last month against the month before: the six that rose most and the six that fell most, in pounds. | The products whose sales went up or down most since September. |
| Which of your pages Google has indexed, and why some aren't. | Which of your pages are in Google, and why some aren't. |
| Each page counts once, on the day Google last crawled it. | Each page sits on the last day Google visited it. |

## The style, line by line

1. **One idea a sentence.** A hint is one short sentence, two at most.
2. **No colons, semicolons or dashes joining two ideas.** Write two sentences. A one-word label such as "Show:" is fine.
3. **No em dashes.** And no comma before the "and" that ends a list: "light, dark or the same as your device".
4. **Name the dates.** "In September", "since September", "Sunday 5 October". Never "the month before" when the month has a name.
5. **Round when it reads easier.** "1 in 10", "about a third". The big number itself stays exact.
6. **Sentence case everywhere.** Spaced capitals come from the look (`text-transform`), never from the words.
7. **Say a thing once on a screen.** One line under the figures, not the same note under every chart.
8. **Promise nothing that doesn't work.** If a row opens nothing, don't say "click a row".
9. **Name what you point at.** "In System Settings", never "here" or "there".
10. **Call one thing by one name**, on every screen. Never "None" in one place and "Off for everyone" in another.

## The words we use

- **Google's own terms name things.** On a label, a heading or a menu, keep Google's words: Indexed, Not indexed, Last crawled, and each reason as Google writes it. The sentence round it is everyday words: "in Google", "visited", "page".
- **Labels use the trade's terms.** Impressions, Clicks, Position, Backlinks, Referring domains, Search volume. Never a word of our own for them, such as "Shown" for Impressions. "Impressions" stays in sentences too.
- **Short headings for busy tables** use the short form SEO tools use, with the full term on hover: KD, CPC, Ref. domains.
- **The websites a company tracks are "tracked websites".** Never "rivals" or "competitors" for them.
- **Use the app's own names.** Classification, never "kind of page". Reading room, Ask Hakken, Tracked keywords.
- **Words a shop owner would use** for everything else. "Average order", "Added but not bought", "Selling more". Never system words such as routine, slot, span or measure.
- **Never "free" on a client screen.** Say what a plan covers.

## Words in each part

| Part | How its words work | Example |
|---|---|---|
| `PageHeader` | The title is the menu's name. The line under it says what the page is, never a figure | Search Console: "How often Google showed your websites, and the clicks they got." |
| `SectionBar` | A short name, a noun, no full stop. A line under it may say what the section shows | Reading room: "What has changed in search and AI, and what's new to read." |
| `Figure` | Its name is the trade's term. Its change names the month | "▼ 41% fewer than the same days last month" |
| `DataTable` | Headings are the trade's terms, short, never wrapping. A page is named by its address in blue, such as `/ai-agency/` | Keyword, Clicks, Impressions, Position |
| `Button` | Says what happens, starting with a verb | "Add a website", "Step into this company" |
| `Notice` | One plain line, then its action | "Bing Webmaster isn't connected yet. Once it is, this chart fills in." |
| `EmptyState` | Says why it's empty and what will fill it | "Nobody has been added to this company yet." |
| A chart's hint | Its dates, and nothing more. Its figures are in its hover | "November and October, lined up by date." |
| `ConfirmationModal` | Asks one yes or no question. The buttons answer it | "Delete this list?" with Cancel and Delete |
| `Select`, `TickSelect` | A short label for what it picks | Show, Compare with, Split by, Dates |

## Phrases to reuse

These are the redone screens' own words. Copy them before writing new ones.

- **Menus:** "Show", "Count", "Colour shows", "Split by" and "Compare with". Compare with only ever offers a period, such as "September" or "No comparison".
- **A change:** "▲ 12 more than September" or "▼ 7% fewer than September". When nothing moved, "No change since September".
- **Squares:** "All your visits in November. That's 3,200 visits. Each square is 1 in every 100."
- **Maps:** "Bigger boxes had more visits."

## One language to write in

People write once, in English. The machine writes every other language (`convex/contentTranslation.ts`). Never a field per language. The screens' own words live in `messages/en.json` and `messages/it.json`, kept in step. Italian keeps the terms Italian SEO tools use, which are mostly the English ones: Backlink, Domain rank, SERP.

## The checks

- `npm run check:reading` fails a client line over 14.
- `npm run check:words` fails a month with no name and a colon or dash joining two ideas. It fails an em dash and a comma before a list's last "and". It also fails Hakken talking about itself, and words the redone screens never use.
- `npm run check:drawing` holds a board to the same rules.
- **A fresh reader** reads every new line before Anthony does. It's a helper that didn't write them (`scripts/words-read.mjs`).

Passing every check is the floor. Read each line aloud. If it sounds like a report or a spreadsheet, write it again.
