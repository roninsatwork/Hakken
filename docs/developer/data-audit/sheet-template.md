# A section's sheet: the template

Every section of the data audit has one sheet, written to this shape, so a full test, a section's test and one
page's test all read the same way. Copy it for a new section. [README](README.md) says how to run a sheet.

Each section has a two-letter prefix, and every screen and part gets an id from it: `SC4` is Search Console's fourth
screen, `SC4.2` its second part. Results name these ids, so a page's test is "run SC4", and a fault reads "SC4.2 wrong
on Last 3 months". Keep the ids stable: a new screen or part takes the next free number, and a removed one keeps its
number, marked "Removed on <date>".

| Section | Prefix | Sheet |
|---|---|---|
| Insights | IN | [insights.md](insights.md) |
| Visibility | VI | [visibility.md](visibility.md) |
| Visibility → Keyword research | KR | [keyword-research.md](keyword-research.md) |
| Generative Search | GS | [generative-search.md](generative-search.md) |
| Search Console | SC | [search-console.md](search-console.md) |
| Google Analytics | GA | [google-analytics.md](google-analytics.md) |
| Microsoft Clarity | CL | [clarity.md](clarity.md) |

---

```markdown
# <Section name>: audit and test sheet

Part of the data audit and test document. [README](README.md) says how to run it.
Written from the code on <date>, at commit <short sha> plus work not yet committed. Before trusting a line about a
screen, read the code behind it again: screens change.

## Where the figures come from

The source, how its figures get in (filled on connecting, the nightly run and its time), what's kept (days, weeks,
months, how far back), how far behind today its newest day is, the saved tables and the main reads. Every named limit
that caps what's read, kept or shown, as `file:CONSTANT = value`.

## Screens that cost money or ask the source

Any screen that buys data, asks Google or another source, or spends credits when it's opened or pressed. A tester
opens these only with Anthony's yes. "None" if there are none.

## Traps in this section

A numbered list of the faults most likely here, each with how to spot it.

## Controls

Every control the section's screens share: the website switch, the Dates menu (which periods, custom dates, Daily,
Weekly and Monthly), Compare with (every choice and how each is named), country, device, sources on or off, tick lists.
Which screens show which, and what each choice must change.

## Screens

### XX1. <Section> → <screen, by the menu's own names>

- **Address:** `/app/...` · **Opened from:** the menu, or a row on XX3
- **Reads:** `convex/file.ts:function` (its arguments) → tables `a`, `b`
- **Controls:** each control on this screen, every choice, and what it must change
- **Automated tests:** the screen's test files and the backend tests behind its reads
- **Checked against the source:** never. A run that checks it puts its date and results file here.

The row below is a real one, Search Console → Performance's Clicks box.

| Id | Part | What it shows | Truth from the source | Trace inside Hakken | Also shown on |
|---|---|---|---|---|---|
| SC4.1 | Box: Clicks | Clicks over the dates, against the dates before | Source: Search Console website · Report: Performance → Search results · Filters: Search type as chosen, Country as chosen · Dates: as chosen · Figure: Total clicks | Fetched: `searchConsoleSync.ts:runStep` (dimension date) · Saved: `searchConsoleDays.clicks` · Read: `searchConsoleReads.ts:searchConsolePerformance` · Worked out: the sum; change = (now − before) ÷ before | SC1.3, SC5.1 |

- **Links:** every clickable thing, and where it must go
- **States:** empty, loading, a failed read, a source off or not connected, too little history
- **Against the source:** where to read the same figure in the source's own report, the filters to set, and the
  known reasons the two can differ
- **The eye:** its screen entry, its own-findings file and its fixture test, or "not wired"

## Forwards

Old addresses that only forward, and where each lands.
```

## The three columns that matter

No figure on a screen is trusted yet (Anthony, 16 December 2026: "I don't trust any of the data on any of the
screens"). So a figure is never proved right by another screen showing the same number: both may read the same
wrong list.

- **Truth from the source** is where the true figure is, outside Hakken's code. Write it in this fixed form, the
  parts joined by " · ", so a script can read it later:
  - Google, Microsoft and the rest: `Source: <the source's own website or API> · Report: <report or request> ·
    Filters: <each filter, or none> · Dates: <as chosen, or fixed> · Figure: <the source's own name for it>`.
  - Bought from a supplier: `Source: saved supplier answer · Record: <request kind> · Field: <field>`, and, for a
    place in Google, `Source: a Google search · Search: <words> · Country: <country> · Figure: position of <address>`.
  - AI answers: `Source: the saved answer · Check: <what to read in its text>`.
  - A figure Hakken makes itself, such as a classification or a score: `Source: none, Hakken's own · Check: <the
    rule, worked by hand on three rows>`.
- **Trace inside Hakken** is each step the figure passes through, so a wrong figure can be traced to the step that
  broke: `Fetched: <file:function, what it asks> · Saved: <table.field> · Read: <file:function> · Worked out: <sum,
  count, ratio or rule>`.
- **Also shown on** lists the ids of other screens with the same figure. They must agree, but agreeing proves
  nothing on its own.
