// npm run check:drawing -- <board.dc.html | canvas.json> [...] (docs/plans/active/design-drift-plan.md, D2)
//
// Fails a drawing that strays from the app: a class the app's stylesheet does
// not have, a colour outside the record of the look and the chart palette, a
// font the app does not use, a table that would scroll sideways, a cluttered
// table (more than the name and five more columns,
// a cell with two lines, a name that wraps), a line of words over a reading
// age of 14, or words that break the writing guide's machine-checkable rules
// (scripts/word-style.mjs: a month left unnamed, a colon or dash joining two
// ideas, Hakken talking about itself, a sentence said twice, "Compare with"
// offering something that isn't a period). Given a canvas's canvas.json, it
// holds the canvas's notes to the same words rules (docs/developer/writing-guide.md).
// Run it on every board and canvas.json before a canvas is published; build
// the kit first (`npm run drawing-kit`).
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { drawingLines, MOST_READING_AGE, readingAge, tooHard } from "./reading-age.mjs";
import { isPeriodChoice, saidTwice, styleFaults } from "./word-style.mjs";
import { ROOT, readThemeRecord } from "./theme-record.mjs";

const KIT_CSS = path.join(ROOT, "docs/design/drawing-kit/build/kit.css");
const CHART_PALETTE = path.join(ROOT, "src/ui/components/charts/chartPalette.ts");
// Google's own "G", drawn in its logo colours where a chart marks a Google update.
const GOOGLE_MARK = path.join(ROOT, "src/ui/components/charts/GoogleMark.tsx");

/** Class names a drawing may use that no stylesheet defines. */
const MARKERS = new Set(["group", "peer", "dark", "lucide"]);
/** The chart library's own class names, which a board copied from the app carries. */
const LIBRARY_CLASS = /^(recharts-|legend-item-|xAxis$|yAxis$)/;
/** Wider than this, a fixed minimum width makes a table scroll on a 1440px screen beside the menus. */
const WIDEST_FIXED = 360;
/** The table rule's most columns, the name and five more: `MOST_TABLE_COLUMNS` in tableRule.ts, held equal by src/table-rule-drift.test.ts. */
export const MOST_TABLE_COLUMNS = 6;

/** A class as Tailwind writes it in a selector. */
export function selectorFor(className) {
  return `.${className.replace(/[^a-zA-Z0-9_-]/g, (ch) => `\\${ch}`)}`;
}

export function allowedColours(theme, paletteSource) {
  const colours = new Set(["#fff", "#ffffff", "#000", "#000000"]);
  for (const value of Object.values(theme)) if (typeof value === "string" && value.startsWith("#")) colours.add(value.toLowerCase());
  for (const match of paletteSource.matchAll(/#[0-9a-fA-F]{6}\b/g)) colours.add(match[0].toLowerCase());
  return colours;
}

/** Each chart's tick boxes standing in the open between its title and its drawing, where there are two or more: how many. */
export function chartTickRows(html) {
  const starts = [...html.matchAll(/data-part="chart-card"/g)].map((match) => match.index);
  return starts.map((start, at) => {
    const card = html.slice(start, starts[at + 1] ?? html.length);
    const drawing = card.search(/<table\b|recharts-|role="img"/);
    const head = (drawing < 0 ? card : card.slice(0, drawing)).split(/(?=<\/?div\b)/);
    let panel = 0;
    let boxes = 0;
    for (const piece of head) {
      // Inside a drop-down drawn open (`role="group"`), until its own div closes.
      if (panel > 0) panel += piece.startsWith("</div") ? -1 : 1;
      else if (/^<div\b[^>]*\brole="group"/.test(piece)) panel = 1;
      if (panel === 0) boxes += (piece.match(/data-part="checkbox"/g) ?? []).length;
    }
    return boxes;
  }).filter((boxes) => boxes > 1);
}

/** A heading cell's words as a person sees them: no tags, and nothing kept for screen readers only. */
const shown = (cell) => cell.replace(/<span\b[^>]*class="[^"]*\bsr-only\b[^"]*"[^>]*>[\s\S]*?<\/span>/g, "").replace(/<[^>]+>/g, "").trim();

/**
 * Which column holds the name, from the table's headings. It's the first, unless that column has no heading, the tick
 * box that draws a row on the chart, or is a leaderboard's Position (Anthony, 2026-12-07, on the SEO Report's
 * leaderboards: "place needs to be the first column", then "Place is Position").
 */
const nameColumn = (cells) => (cells.length > 0 && ["", "Position"].includes(shown(cells[0])) ? 1 : 0);

/**
 * The words in a table's rows that are ours. The name column holds the website's own words, a page's title as the
 * website wrote it, so it's left to the website. Every other cell is ours: a Features table's descriptions, a status,
 * a row across the table that says it's empty. On 21 November 2026 board 3 of the Features canvas carried "The phone
 * line's history — every call…" in a row, and the words rules never saw it (Anthony: "why is there an em dash then").
 */
export function tableCellWords(html) {
  const words = [];
  for (const table of html.matchAll(/<table\b[\s\S]*?<\/table>/g)) {
    const head = table[0].match(/<thead\b[\s\S]*?<\/thead>/)?.[0] ?? "";
    const headRow = [...head.matchAll(/<tr\b[\s\S]*?<\/tr>/g)].at(-1)?.[0] ?? "";
    const cells = [...headRow.matchAll(/<th\b[^>]*>([\s\S]*?)<\/th>/g)].map((cell) => cell[1]);
    const nameAt = nameColumn(cells);
    const body = table[0].match(/<tbody\b[\s\S]*?<\/tbody>/)?.[0] ?? "";
    for (const row of body.matchAll(/<tr\b[\s\S]*?<\/tr>/g)) {
      const tds = [...row[0].matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/g)].map((td) => td[1]);
      // A row across the table (empty, loading, an opened detail) is all ours.
      const across = cells.length > 0 && tds.length !== cells.length;
      tds.forEach((td, at) => {
        if (across || at !== nameAt) words.push(...drawingLines(td));
      });
    }
  }
  return words;
}

/** The problems in one drawing, each a line a person can act on. */

/**
 * A page is named by its address, in blue (Anthony, 16 December 2026, holding Search Console's Pages, which showed "AI
 * Agency | Agent Automation Company | Lond…", beside Insights' Pages, which showed "/ai-agency/": "all screens in the
 * app to this standard", then "we need a rule to make this a table standard going forward so other agents when they
 * draw screens use this method"). A column headed Page writes each page's address, "/" for the home page and the
 * website too for another website's page, as a blue link to the page's own screen (the kit's PageLinkCell), its title
 * on hover only. A count of pages (a number) is left alone.
 */
const PAGE_HEADING = /^((your|their|its|landing|top|next|cited|linked|best|busiest|referring|main|ranking|target|source)\s+)?(pages?|urls?|address(es)?)$/i;
/** A path ("/ai-agency/", "/hub/x/#types and uses", "/search?q=brass"), or another website's host and path ("rival.co.uk/"). */
const PAGE_ADDRESS = /^\/[^\s#]*(#.*)?$|^[a-z0-9-]+(\.[a-z0-9-]+)+\/[^\s#]*(#.*)?$/i;
/** What a Page column shows where there's no page: a dash, or Google's and Hakken's words for none. */
const NO_PAGE = /^([–—-]|\(not set\)|\(other\)|page not known|no page( saved)?|not known)$/i;

export function pageNameProblems(columns) {
  const problems = [];
  for (const { heading, cell } of columns) {
    // The page's own link, when it has one: a "was /old/" line under it or a website's mark before it isn't its name.
    const link = cell.match(/<a\b([^>]*)>([\s\S]*?)<\/a>/);
    const text = shown(link ? link[2] : cell);
    if (text === "" || NO_PAGE.test(text) || /^[\d.,%\s–-]+$/.test(text)) continue;
    if (!PAGE_ADDRESS.test(text)) {
      problems.push(`the ${heading} column names a page by its title or in words. Write its address, such as /ai-agency/ or / for the home page, with the title on hover only (PageLinkCell)`);
    } else if (!link || !/\btext-info\b/.test(link[1])) {
      problems.push(`the ${heading} column's address isn't a blue link. Draw it as the kit's PageLinkCell: small, blue, one line, opening the page's own screen`);
    } else if (!/\btruncate\b/.test(link[1]) || !/\btext-\[12px\]/.test(link[1])) {
      problems.push(`the ${heading} column's address isn't small and on one line. Draw it as the kit's PageLinkCell: 12px, cut with "…", whole on hover`);
    }
  }
  return problems;
}

/** How many table boxes (`data-part="table"`) are open at a point in a board's markup. */
function openTablesBefore(html, at) {
  const open = [];
  for (const tag of html.slice(0, at).matchAll(/<div\b[^>]*>|<\/div>/g)) {
    if (tag[0] === "</div>") open.pop();
    else open.push(/\bdata-part="table"/.test(tag[0]));
  }
  return open.filter(Boolean).length;
}

export function checkDrawing(html, { kitCss, colours, appSource = "" }) {
  const problems = [];
  const own = new Set();
  for (const style of html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)) {
    for (const match of style[1].matchAll(/\.([A-Za-z_][\w-]*)/g)) own.add(match[1]);
  }

  const unknown = new Set();
  for (const match of html.matchAll(/\sclass="([^"]*)"/g)) {
    // HTML writes & < > " inside an attribute escaped: `[&>p]:mb-0` arrives as `[&amp;&gt;p]:mb-0`.
    const classes = match[1].replace(/&amp;/g, "&").replace(/&gt;/g, ">").replace(/&lt;/g, "<").replace(/&quot;/g, '"');
    for (const token of classes.replace(/\{\{[^}]*\}\}/g, " ").split(/\s+/).filter(Boolean)) {
      if (MARKERS.has(token) || own.has(token) || token.startsWith("lucide-") || LIBRARY_CLASS.test(token)) continue;
      // A marker the app's own code writes (custom-scrollbar, google-update-markers): no style, but the app's.
      if (!kitCss.includes(selectorFor(token)) && !appSource.includes(token)) unknown.add(token);
    }
  }
  for (const token of unknown) problems.push(`class "${token}" is not in the app's stylesheet — take the part from parts.html`);

  // Classes are checked above (the app's own `border-[#161616]` is the app's);
  // links point at anchors, not colours.
  const withoutClasses = html.replace(/\s(class|href)="[^"]*"/g, " ");
  const offTheme = new Set();
  for (const match of withoutClasses.matchAll(/#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})\b/g)) {
    const hex = match[0].toLowerCase();
    if (!colours.has(hex)) offTheme.add(hex);
  }
  for (const hex of offTheme) problems.push(`colour ${hex} is not in hakken.theme.json or the chart palette — use a theme class`);
  // A browser writes a colour it was given as rgb(); read it back as the colour it is.
  for (const match of withoutClasses.matchAll(/\brgba?\(\s*(\d+),\s*(\d+),\s*(\d+)[^)]*\)/g)) {
    const hex = `#${[match[1], match[2], match[3]].map((n) => Number(n).toString(16).padStart(2, "0")).join("")}`;
    if (!colours.has(hex)) problems.push(`colour ${match[0]} is not in hakken.theme.json or the chart palette — use a theme class`);
  }
  for (const match of withoutClasses.matchAll(/\bhsla?\(\s*\d[^)]*\)/g)) problems.push(`colour ${match[0]} is written by hand — use a theme class`);

  // The app's fonts: Inter for words, JetBrains Mono for numbers.
  for (const link of html.matchAll(/fonts\.googleapis\.com\/css2\?([^"'\s>]+)/g)) {
    for (const family of link[1].matchAll(/family=([^:&]+)/g)) {
      if (!["Inter", "JetBrains+Mono"].includes(family[1])) problems.push(`font ${family[1].replace(/\+/g, " ")} is not the app's — words are Inter, numbers JetBrains Mono`);
    }
  }
  for (const match of html.matchAll(/font-family:\s*([^;"}]+)/g)) {
    const first = match[1].split(",")[0].trim().replace(/['"]/g, "");
    if (!["Inter", "JetBrains Mono", "inherit", "var(--font-sans)", "var(--font-mono)"].includes(first)) problems.push(`font ${first} is not the app's — words are Inter, numbers JetBrains Mono`);
  }

  // A table's search and filters sit in a box of their own above the table's box, with a gap between them (Anthony,
  // 17 December 2026, on the SEO Reports canvas: inside the box the search read as a row, "this looks like one table
  // with three rows", so "split the table out onto 2 boxes with the gap between them", then "that's the new style -
  // and every table should follow this style"). It replaces the rule of 26 November, which put them inside. The shared
  // table draws them so (`ControlsBox`), so a copy of today's page is held to it too.
  for (const search of html.matchAll(/data-part="search"/g)) {
    if (openTablesBefore(html, search.index) > 0) {
      problems.push("a table's search box sits inside the table's box. Put the search and the filters in a box of their own above the table, with a gap between them (ControlsBox)");
    }
  }

  // A filter that narrows a list is a tick list, never a one-choice dropdown with an "all" option (Anthony,
  // 2026-11-26: "make this a rule - multi select drop downs"). A copy of today's page is let through.
  if (!/<!--\s*copied-from-app/.test(html)) {
    for (const chip of html.matchAll(/<div\b[^>]*data-part="filter"[^>]*data-part-label="([^"]*)"[^>]*>[\s\S]*?<select\b[^>]*>([\s\S]*?)<\/select>/g)) {
      const first = chip[2].match(/<option\b([^>]*)>([^<]*)<\/option>/);
      // A picker of dates shows one at a time and stays a Select (AGENTS.md, "Filters are tick lists"): Usage's month
      // menu opens on "This month", with no value, and every other choice is a month (2 December 2026).
      const values = [...chip[2].matchAll(/<option\b[^>]*\bvalue="([^"]*)"/g)].map((option) => option[1]);
      if (values.length > 1 && values.slice(1).every((value) => /^\d{4}-\d{2}(-\d{2})?$/.test(value))) continue;
      if (first && (/value=""/.test(first[1]) || /^(All|Every|Any)\b/.test(first[2].trim()))) {
        problems.push(`the "${chip[1]}" filter picks one choice. A filter is a tick list: TickSelect, every choice ticked to start, as Mentions' Show`);
      }
    }
    // No switches (Anthony, 2026-12-01, on the Local redo canvas: "we dont allow these switches - remember this - its a
    // mistake every agent makes", then "we dont do switches in charts or tables - we do drop downs"). A row of buttons
    // that picks one view or one choice (`SegmentedChoice`, Sites' `SiteViewSwitch`) is never drawn, on a chart, a
    // table, a card or a form.
    const groups = [...html.matchAll(/<[a-z]+\b[^>]*\brole="radiogroup"[^>]*>/g)];
    for (const group of groups) {
      const label = group[0].match(/\baria-label="([^"]*)"/)?.[1] ?? group[0].match(/\bdata-part-label="([^"]*)"/)?.[1] ?? "";
      problems.push(`${label ? `"${label}" is` : "this is"} a switch. Charts, tables and forms use drop-downs: a Select whose chip says "Show: …", or a TickSelect for a filter (AGENTS.md, "No view switches")`);
    }
    // A switch drawn by hand, its buttons without the group around them.
    if (groups.length === 0 && /<button\b[^>]*\brole="radio"/.test(html)) {
      problems.push(`a row of buttons picks one choice: a switch. Charts, tables and forms use drop-downs: a Select whose chip says "Show: …", or a TickSelect for a filter (AGENTS.md, "No view switches")`);
    }
  }

  // A chart's lines are picked in one drop-down (Anthony, 18 December 2026, of fifteen channels ticked in two rows over a
  // chart: "Too many boxes like this is banned these need to be in a multi select drop down"). A copy of today's page is let
  // through. Tick boxes in a table, or in a drop-down drawn open, are where they belong.
  if (!/<!--\s*copied-from-app/.test(html)) {
    for (const row of chartTickRows(html)) {
      problems.push(`${row} tick boxes in a row over a chart. Put them in one drop-down: TickSelect, as "Channels: Every channel" (AGENTS.md, "A chart's lines are picked in a drop-down")`);
    }
  }

  for (const match of html.matchAll(/min-width:\s*(\d+)px/g)) {
    if (Number(match[1]) > WIDEST_FIXED) problems.push(`min-width ${match[1]}px — tables fit the page; size number columns to their headings`);
  }
  // A minimum width that still holds on a laptop. The kit's phone-only one
  // (`min-w-[720px] lg:min-w-0`) is fine: from a laptop up it is none. No table scrolls sideways (Anthony, 17 December
  // 2026, of the Seven tables made lean canvas: "build lean tables and this is our standard going forward"), so Content
  // gap's approval of 30 September is gone. Only a copy of today's page (`<!-- copied-from-app -->`) is let through,
  // as it is what a redraw is there to fix.
  const todaysPage = /<!--\s*copied-from-app/.test(html);
  for (const match of todaysPage ? [] : html.matchAll(/class="([^"]*)"/g)) {
    const classes = match[1].split(/\s+/);
    if (classes.some((token) => /^(lg|xl):min-w-0$/.test(token))) continue;
    for (const token of classes) {
      const wide = token.match(/^min-w-\[(\d+)px\]$/);
      if (wide && Number(wide[1]) > WIDEST_FIXED) problems.push(`min-w-[${wide[1]}px] — tables fit the page; size number columns to their headings`);
    }
  }

  // The table rule (src/ui/components/screens/tableRule.ts): the name and at most five more columns. A first column with
  // no heading of its own, the tick box that draws a row on the chart, doesn't count. Keywords' board of 17 November had
  // nine, was agreed, and was built: in a narrower window the keyword got 68 pixels, a word to a line.
  // A board copied from the app (`<!-- copied-from-app -->`) is today's page, which a redraw is there to fix; a
  // `CompactList` — a chart's score strip, a few rows inside a panel that has already introduced itself — isn't a list
  // table, and the rule is about list tables (`DataTable`).
  const copied = /<!--\s*copied-from-app/.test(html);
  for (const table of copied ? [] : html.matchAll(/<table\b[\s\S]*?<\/table>/g)) {
    if (/data-part="compact-list"[^<]*>\s*$/.test(html.slice(Math.max(0, (table.index ?? 0) - 200), table.index))) continue;
    const head = table[0].match(/<thead\b[\s\S]*?<\/thead>/)?.[0] ?? table[0];
    const row = [...head.matchAll(/<tr\b[\s\S]*?<\/tr>/g)].at(-1)?.[0] ?? "";
    const cells = [...row.matchAll(/<th\b[^>]*>([\s\S]*?)<\/th>/g)].map((cell) => cell[1]);
    const counted = cells.length - (cells.length > 0 && shown(cells[0]) === "" ? 1 : 0);
    if (counted > MOST_TABLE_COLUMNS) {
      problems.push(`a table of ${counted} columns, and the most is ${MOST_TABLE_COLUMNS}: the name and ${MOST_TABLE_COLUMNS - 1} more, besides a tick box for the chart — put the rest on the row's own screen`);
    }
    // The rest of the lean table's look, as Anthony settled it on the lean Keywords board (2026-11-17: "thats better, how
    // we make this a rule so all tables we draw are like this"). No limit on a heading's letters: "impressions is to long
    // a heading" was said of that one table (2026-12-15: "that was one table - that's not a global rule"), and a heading
    // keeps the industry's own term, Impressions, never a renamed one. A table's heading shortens it to IMPS, the whole
    // word on hover (2026-12-17: "called impressions IMPS").
    // One line a row: "its the two lines thats not good", "remove the %". Nothing stacked in a cell, a move shown alone.
    const nameAt = nameColumn(cells);
    const pageAt = cells.flatMap((cell, at) => (PAGE_HEADING.test(shown(cell).replace(/[↑↓▲▼⇅]/g, "").trim()) ? [at] : []));
    const body = table[0].match(/<tbody\b[\s\S]*?<\/tbody>/)?.[0] ?? "";
    for (const bodyRow of body.matchAll(/<tr\b[\s\S]*?<\/tr>/g)) {
      const tds = [...bodyRow[0].matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/g)].map((td) => td[1]);
      if (tds.length !== cells.length) continue; // a loading, empty or opened-detail row across the table
      problems.push(...pageNameProblems(pageAt.map((at) => ({ heading: shown(cells[at]), cell: tds[at] }))));
      if (tds.some((td) => /\bflex-col\b|<br\b/.test(td))) problems.push("a cell with two lines — each row is one line: a move is its own Up or down column, shown alone, and the rest goes on the row's own screen");
      // The name on one line, cut with "…" and whole on hover (`cut`), never wrapped a word to a line.
      if (tds[nameAt] !== undefined && !/\btruncate\b/.test(tds[nameAt])) problems.push("the name column wraps — cut it to one line with \"…\", whole on hover (RecordLinkCell's `cut`), with min-w-[160px] on the column");
    }
  }

  // A canvas repeat or branch inside a table: a browser lifts any element a
  // table may not hold out of it, so the rows draw above the table or not at
  // all. Write a table's rows out, with holes for what changes.
  let tableDepth = 0;
  for (const tag of html.matchAll(/<(\/?)(table|sc-for|sc-if)\b/g)) {
    if (tag[2] === "table") tableDepth += tag[1] ? -1 : 1;
    else if (!tag[1] && tableDepth > 0) problems.push(`<${tag[2]}> inside a table — a browser moves it out; write the rows out, with holes for what changes`);
  }

  problems.push(...drawingWordProblems(html));

  const counted = new Map();
  for (const problem of problems) counted.set(problem, (counted.get(problem) ?? 0) + 1);
  return [...counted].map(([problem, times]) => (times > 1 ? `${problem} (${times} times)` : problem));
}

/**
 * A third party's words, shown as they wrote them and marked `data-words="source"`, such as Google's post on an update as
 * the Reading room shows it. The words rules are for our own words (Anthony, 7 December 2026: "the check is for our own
 * words not a third party's"), so these are taken out before the rules read a board.
 */
export const withoutSourceWords = (html) => html.replace(/<(\w+)\b[^>]*\bdata-words="source"[^>]*>[\s\S]*?<\/\1>/g, "\n");

/**
 * The words faults on a board (scripts/reading-age.mjs, scripts/word-style.mjs): a line over the reading age, a style
 * fault, a sentence said twice, or a "Compare with" that isn't a period. A board copied from the app carries
 * `<!-- copied-from-app -->` and is let through: its words are today's, which is what a redraw is there to fix.
 * The words hook (scripts/words-hook.mjs) runs this on each write of a board.
 */
export function drawingWordProblems(board) {
  if (/<!--\s*copied-from-app/.test(board)) return [];
  const html = withoutSourceWords(board);
  const problems = [];
  for (const line of drawingLines(html)) {
    if (tooHard(line)) problems.push(`reading age ${readingAge(line).toFixed(1)}, and the most is ${MOST_READING_AGE}. Say it more simply: "${line}"`);
  }
  // The words rules judge our words, and a table's name column is the website's own: a page's title, as it wrote it.
  // The rest of a row is ours (tableCellWords). A row may say what the row above said, so only lines outside the
  // rows count as said twice.
  const ours = drawingLines(html.replace(/<tbody\b[\s\S]*?<\/tbody>/g, "\n"));
  for (const line of [...ours, ...tableCellWords(html)]) for (const { fix } of styleFaults(line)) problems.push(`${fix} "${line}"`);
  for (const sentence of saidTwice(ours)) problems.push(`said more than once on one board. Say it once, where it belongs: "${sentence}"`);
  // "Compare with" is only ever a period on the redone screens: September, the same days last year, no comparison.
  for (const menu of html.matchAll(/<select\b[^>]*aria-label="Compare with"[^>]*>([\s\S]*?)<\/select>/g)) {
    const choices = [...menu[1].matchAll(/<option\b[^>]*>([^<]*)<\/option>/g)].map((option) => option[1].trim());
    const others = choices.filter((choice) => !isPeriodChoice(choice));
    if (others.length > 0) problems.push(`"Compare with" offers ${others.map((choice) => `"${choice}"`).join(", ")}, which isn't a period. Compare with is only for a period. Use Show for another choice.`);
  }
  return problems;
}

/** Kinds of note on a canvas that aren't words to read: a title, or a shape the person drew. */
const NOT_A_NOTE = new Set(["title1", "rect", "oval", "pen", "line", "arrow", "image"]);

/** The problems in a canvas's notes (its canvas.json), each paragraph held to the reading age and the words rules. */
export function checkCanvasNotes(index) {
  const problems = [];
  for (const [id, note] of Object.entries(index.notes ?? {})) {
    if (NOT_A_NOTE.has(note.kind) || typeof note.text !== "string") continue;
    for (const paragraph of note.text.split(/\n+/).map((part) => part.trim()).filter(Boolean)) {
      if (tooHard(paragraph)) problems.push(`note "${id}": reading age ${readingAge(paragraph).toFixed(1)}, and the most is ${MOST_READING_AGE}. Say it more simply: "${paragraph}"`);
      for (const { fix } of styleFaults(paragraph)) problems.push(`note "${id}": ${fix} "${paragraph}"`);
    }
  }
  return problems;
}

/** Every component's source, to tell the app's own marker classes from invented ones. */
function appSourceText(dir) {
  return readdirSync(dir).map((name) => {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) return appSourceText(full);
    return /\.tsx?$/.test(name) && !/\.test\./.test(name) ? readFileSync(full, "utf8") : "";
  }).join("\n");
}

/** What a board is checked against: the kit's stylesheet, the app's own marker classes and the look's colours. Null with no kit built. */
export function drawingContext() {
  if (!existsSync(KIT_CSS)) return null;
  return {
    kitCss: readFileSync(KIT_CSS, "utf8"),
    appSource: appSourceText(path.join(ROOT, "src")),
    colours: allowedColours(readThemeRecord(), `${readFileSync(CHART_PALETTE, "utf8")}\n${readFileSync(GOOGLE_MARK, "utf8")}`),
  };
}

/** The problems in one board or canvas.json on disk. */
export function checkFile(file, context) {
  return file.endsWith(".json")
    ? checkCanvasNotes(JSON.parse(readFileSync(file, "utf8")))
    : checkDrawing(readFileSync(file, "utf8"), context);
}

function main(files) {
  if (files.length === 0) {
    console.error("Usage: npm run check:drawing -- <board.dc.html | canvas.json> [...]");
    process.exit(2);
  }
  const context = drawingContext();
  if (!context) {
    console.error("check:drawing: no kit yet — run `npm run drawing-kit` first.");
    process.exit(2);
  }
  let failed = 0;
  for (const file of files) {
    const problems = checkFile(file, context);
    if (problems.length === 0) {
      console.log(`✓ ${file}`);
    } else {
      failed++;
      console.error(`✗ ${file}`);
      for (const problem of problems) console.error(`    ${problem}`);
    }
  }
  if (failed) {
    console.error(`check:drawing: ${failed} of ${files.length} drawing(s) stray from the app.`);
    process.exit(1);
  }
  console.log(`check:drawing: ${files.length} drawing(s) drawn from the app.`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) main(process.argv.slice(2));
