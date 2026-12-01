# Taking Web mentions out of Visibility (30 November 2026)

Anthony, 30 November 2026, culling Visibility's pages. Asked whether Web mentions repeats Generative Search, he was
told it doesn't (web pages naming the business, not AI answers), that All mentions and Against rivals were thin on
ronins.co.uk (4 mentions in 12 months, 9 across five businesses in 3 months) and that Where to get listed was the
strong page. He asked what Where to get listed costs (about $0.027 a pair of rivals a month), then said "Yes. Remove
where to get listed too": the whole section.

**Status:** built on dev on 30 November 2026, not committed.

## What changes

- **The menu.** The Web mentions group and its three pages (All mentions, Against rivals, Where to get listed) leave
  Visibility's menu.
- **Old addresses forward** to the website's Overview, the address kept whole (`SiteForward`).
- **The eye.** The three screens' entries, own rules, briefs and box words go. Generative Search's Websites AI cites box
  no longer offers "Where to get listed" as a step.
- **Ask Hakken and the chat apps.** The `mentions` and `mentionsRivals` screens Ask Hakken could read, and the three
  chat-app screens, go.
- **Usage.** Past eye presses on All mentions show with no page name, as for any page taken out.
- **Words.** Each page's words and menu names, in English and Italian, and their entries on the frozen lists.

## What stays, for now

- **The two purchases** (`web_mentions`, the AI check on each new page, and `link_gap`): Generative Search's page for
  one website AI cites (`brand-radar/website`) reads them for "Rivals it links to", "Its strength" and the "On it"
  column (Names you, Links to them, Not linked to you). Stopping them is Anthony's call: about $0.42 a run for
  ronins.co.uk, and that page loses those parts.

## Built, beyond the list above

- **Saved looks.** The three pages' approved looks (`WebMentions`, `WebMentionsRivals`, `ListingsGap`) and their test are
  gone. Against rivals' table is off the frozen table list (50 now).
- **Guides.** The Web mentions guides (developer and user) carry a dated note.
- **Kept, not cleaned up.** The reads in `siteWebMentions.ts` for the three pages (`webMentions`,
  `mentionsAgainstRivals`, `whereToGetListed`), their box rules (`sees/mentions.ts`) and box words: nothing on screen
  calls them, but the size test (`mentionsLoad.test.ts`) and the box-rule tests read through them. The page words
  (`sites.mentions`) stay too: Local's business page reads them.

## Checked

- Type check, lint on the changed files, every guard (`check:guards`), `git diff --check`.
- Every test that imports a changed file (518 files, 5,172 tests), and the drift, Sites, Generative Search and edited
  tests (175 files, 2,001 tests). All pass. In Chrome on ronins.co.uk: the menu ends at Backlinks, and All mentions and
  Where to get listed forward to the Overview with the dates kept.

## Not done

- The full check, coverage, the smoke tests and the build.
