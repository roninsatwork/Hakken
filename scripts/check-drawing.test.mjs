import { describe, expect, test } from "vitest";
import { allowedColours, checkDrawing, drawingWordProblems, selectorFor } from "./check-drawing.mjs";

// A sliver of the app's stylesheet, and the look's colours.
const kitCss = `${selectorFor("text-foreground")}{} ${selectorFor("bg-brand/5")}{} ${selectorFor("hover:text-info")}:hover{} ${selectorFor("border-[#161616]")}{}`;
const colours = allowedColours({ darkBg: "#222224", brandColorHex: "#E8E4DC" }, "export const CHART_SERIES_ORANGE = \"#f97316\";");
const check = (html) => checkDrawing(html, { kitCss, colours });

describe("check:drawing", () => {
  test("a third party's words marked data-words=\"source\" are left as they wrote them, and ours beside them are still read", () => {
    const google = "Preannounced the December 2026 core update, which focuses on multiple improvements to how our systems understand and rank relevant content (including for longer and more complex questions), as well as improving personalized results for people who have personalization turned on.";
    expect(drawingWordProblems(`<p data-words="source" class="text-[16.5px]">${google}</p>`)).toEqual([]);
    expect(drawingWordProblems(`<p>${google}</p>`)[0]).toMatch(/^reading age/);
    expect(drawingWordProblems(`<div><p data-words="source">${google}</p><p>${google}</p></div>`)[0]).toMatch(/^reading age/);
  });

  test("a drawing made of the app's classes and colours passes", () => {
    expect(check(`<style>.hk-own{}</style><div class="text-foreground bg-brand/5 hover:text-info {{row.cls}} hk-own"><svg stroke="#f97316"></svg><span style="color: #E8E4DC">x</span></div>`)).toEqual([]);
  });

  test("a class the app does not have fails, once however often it is used", () => {
    expect(check(`<div class="kit-figure"></div><div class="kit-figure"></div>`)).toEqual([
      `class "kit-figure" is not in the app's stylesheet — take the part from parts.html`,
    ]);
  });

  test("a colour outside the look fails; the app's own arbitrary class does not", () => {
    expect(check(`<div class="border-[#161616]" style="color: #ff5a1f"></div>`)).toEqual([
      "colour #ff5a1f is not in hakken.theme.json or the chart palette — use a theme class",
    ]);
    expect(check(`<a href="#add" style="background: rgba(255,90,31,0.05)"></a>`)).toEqual([
      "colour rgba(255,90,31,0.05) is not in hakken.theme.json or the chart palette — use a theme class",
    ]);
    // The chart palette's orange, as a browser writes it back.
    expect(check(`<span style="color: rgb(249, 115, 22)"></span>`)).toEqual([]);
  });

  test("the app's fonts pass; any other fails", () => {
    expect(check(`<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500&family=JetBrains+Mono:wght@400">`)).toEqual([]);
    expect(check(`<link href="https://fonts.googleapis.com/css2?family=Roboto:wght@400">`)).toEqual(["font Roboto is not the app's — words are Inter, numbers JetBrains Mono"]);
    expect(check(`<div style="font-family: Georgia, serif"></div>`)).toEqual(["font Georgia is not the app's — words are Inter, numbers JetBrains Mono"]);
  });

  test("a table that would scroll sideways on a laptop fails; the kit's phone-only minimum does not", () => {
    expect(check(`<div style="min-width: 900px"></div>`)).toEqual(["min-width 900px — tables fit the page; size number columns to their headings"]);
    const laptop = checkDrawing(`<table class="min-w-[900px]"></table>`, { kitCss: `${selectorFor("min-w-[900px]")}{}`, colours });
    expect(laptop).toEqual(["min-w-[900px] — tables fit the page; size number columns to their headings"]);
    const phoneOnly = checkDrawing(`<table class="min-w-[720px] lg:min-w-0"></table>`, { kitCss: `${selectorFor("min-w-[720px]")}{} ${selectorFor("lg:min-w-0")}{}`, colours });
    expect(phoneOnly).toEqual([]);
    expect(check(`<div style="min-width: 240px"></div>`)).toEqual([]);
  });

  test("a class written escaped in HTML is read as the class it is", () => {
    const css = `${selectorFor("[&>p]:mb-0")}{}`;
    expect(checkDrawing(`<div class="[&amp;&gt;p]:mb-0"></div>`, { kitCss: css, colours })).toEqual([]);
  });

  test("no redrawn table scrolls sideways; only a copy of today's page may (17 December 2026)", () => {
    const css = `${selectorFor("min-w-[1100px]")}{}`;
    expect(checkDrawing(`<table class="min-w-[1100px]"></table>`, { kitCss: css, colours })).toHaveLength(1);
    expect(checkDrawing(`<!-- tables-fit: approved sideways scroll (Content gap, 2026-09-30) --><table class="min-w-[1100px]"></table>`, { kitCss: css, colours })).toHaveLength(1);
    expect(checkDrawing(`<!-- copied-from-app: /app/sites/x/competitors/gap --><table class="min-w-[1100px]"></table>`, { kitCss: css, colours })).toEqual([]);
  });

  test("the chart library's class names, and the app's own markers, are not invented parts", () => {
    expect(checkDrawing(`<g class="recharts-layer xAxis"></g><div class="custom-scrollbar"></div>`, { kitCss, colours, appSource: "className=\"custom-scrollbar\"" })).toEqual([]);
    expect(checkDrawing(`<div class="made-up-part"></div>`, { kitCss, colours, appSource: "" })).toHaveLength(1);
  });

  test("a canvas repeat inside a table fails; outside one it is fine", () => {
    expect(check(`<table><tbody><sc-for list="{{rows}}" as="row"><tr><td>{{row.name}}</td></tr></sc-for></tbody></table>`)).toEqual([
      "<sc-for> inside a table — a browser moves it out; write the rows out, with holes for what changes",
    ]);
    expect(check(`<sc-for list="{{rows}}" as="row"><div>{{row.name}}</div></sc-for><table><tbody><tr><td>{{rows.r0.name}}</td></tr></tbody></table>`)).toEqual([]);
  });

  test("a cluttered table fails: more than the name and five more columns, a tick box for the chart left out", () => {
    const head = (cells) => `<table><thead><tr>${cells.map((cell) => `<th>${cell}</th>`).join("")}</tr></thead><tbody><tr><td>x</td></tr></tbody></table>`;
    const tick = `<span class="sr-only">On the chart</span>`;
    const check = (html) => checkDrawing(html, { kitCss: `${kitCss} ${selectorFor("sr-only")}{}`, colours });
    const lean = ["Keyword", "Clicks", "Up or down", "Shown", "Position", "Pages"];
    expect(check(head([tick, ...lean]))).toEqual([]);
    expect(check(head([tick, ...lean, "Top page"]))).toEqual([
      "a table of 7 columns, and the most is 6: the name and 5 more, besides a tick box for the chart — put the rest on the row's own screen",
    ]);
    // A column of buttons with no heading at the end still counts: only a first column's tick box doesn't.
    expect(check(head([...lean, `<span class="sr-only">Actions</span>`]))).toHaveLength(1);
    // Headings over groups of columns come first: the last heading row is the one counted.
    expect(check(`<table><thead><tr><th colspan="7">Group</th></tr><tr>${[tick, ...lean].map((cell) => `<th>${cell}</th>`).join("")}</tr></thead></table>`)).toEqual([]);
  });

  test("the lean table's look: the industry's own headings, one line a row, the name cut to one line", () => {
    const check = (html) => checkDrawing(html, { kitCss: `${kitCss} ${selectorFor("sr-only")}{} ${selectorFor("truncate")}{} ${selectorFor("flex-col")}{} ${selectorFor("text-info")}{} ${selectorFor("text-[12px]")}{} ${selectorFor("text-[13px]")}{} ${selectorFor("block")}{}`, colours });
    const table = (headings, cells) => `<table><thead><tr>${headings.map((cell) => `<th>${cell}</th>`).join("")}</tr></thead><tbody><tr>${cells.map((cell) => `<td>${cell}</td>`).join("")}</tr></tbody></table>`;
    const tick = `<span class="sr-only">On the chart</span>`;
    const name = `<a class="truncate">antique brass kitchen handles</a>`;
    // The lean Keywords board: the move alone, the keyword cut.
    expect(check(table([tick, "Keyword", "Clicks", "Up or down", "Impressions", "CTR", "Position"], ["", name, "13", "▲ 2", "1,709", "0.8%", "7.7"]))).toEqual([]);
    // A heading keeps the industry's own term, however long (2026-12-15: "that was one table - that's not a global rule").
    expect(check(table(["Keyword", "Impressions"], [name, "1,709"]))).toEqual([]);
    // "its the two lines thats not good": a share under the move.
    expect(check(table(["Keyword", "Up or down"], [name, `<span class="flex-col"><span>▲ 2</span><span>18.2%</span></span>`]))).toEqual([
      "a cell with two lines — each row is one line: a move is its own Up or down column, shown alone, and the rest goes on the row's own screen",
    ]);
    // A keyword left to wrap a word to a line.
    expect(check(table(["Keyword", "Clicks"], ["antique brass kitchen handles", "13"]))).toEqual([
      'the name column wraps — cut it to one line with "…", whole on hover (RecordLinkCell\'s `cut`), with min-w-[160px] on the column',
    ]);
    // A leaderboard's Position comes first ("place needs to be the first column", "Place is Position"), and the name
    // after it is still cut.
    expect(check(table(["Position", "Website", "Traffic"], ["1", `<a class="truncate">pixelfield.co.uk</a>`, "4,900"]))).toEqual([]);
    expect(check(table(["Position", "Website", "Traffic"], ["1", "pixelfield.co.uk", "4,900"]))).toEqual([
      'the name column wraps — cut it to one line with "…", whole on hover (RecordLinkCell\'s `cut`), with min-w-[160px] on the column',
    ]);
    // A page by its address in blue, the title on hover only (16 December 2026: "all screens in the app to this standard").
    const page = (inside) => `<a class="block truncate text-[12px] text-info" title="AI Agency | Agent Automation Company">${inside}</a>`;
    expect(check(table(["Page", "Clicks"], [page("/ai-agency/"), "13"]))).toEqual([]);
    expect(check(table(["Page", "Clicks"], [page("/"), "13"]))).toEqual([]);
    expect(check(table(["Keyword", "Their page"], [name, page("rival.co.uk/door-handles/")]))).toEqual([]);
    expect(check(table(["Website", "Pages"], [`<a class="truncate">rival.co.uk</a>`, "1,204"]))).toEqual([]);
    expect(check(table(["Page", "Clicks"], [page("AI Agency | Agent Automation Company"), "13"]))).toEqual([
      "the Page column names a page by its title or in words. Write its address, such as /ai-agency/ or / for the home page, with the title on hover only (PageLinkCell)",
    ]);
    expect(check(table(["Page", "Clicks"], [page("Home page"), "13"]))).toEqual([
      "the Page column names a page by its title or in words. Write its address, such as /ai-agency/ or / for the home page, with the title on hover only (PageLinkCell)",
    ]);
    // The edges the audit of 16 December 2026 found: a section's words, a query, a placeholder, a "was" line under the
    // link, a website's mark before it, other headings for a page, a title with a dot, a link drawn large.
    expect(check(table(["Page", "Clicks"], [page("/hub/x/#types and uses"), "13"]))).toEqual([]);
    expect(check(table(["Page", "Clicks"], [page("/search?q=brass"), "13"]))).toEqual([]);
    expect(check(table(["Page", "Clicks"], [`<span class="truncate">(not set)</span>`, "13"]))).toEqual([]);
    expect(check(table(["Landing page", "Clicks"], [`<span class="truncate">Page not known</span>`, "13"]))).toEqual([]);
    expect(check(table(["Page", "Clicks"], [`<span>${page("/new/")}<span>was /old/</span></span>`, "13"]))).toEqual([]);
    expect(check(table(["Page", "Clicks"], [`<span><span>R</span>${page("/ai-agency/")}</span>`, "13"]))).toEqual([]);
    expect(check(table(["URL", "Clicks"], [page("Node.js"), "13"]))).toEqual([
      "the URL column names a page by its title or in words. Write its address, such as /ai-agency/ or / for the home page, with the title on hover only (PageLinkCell)",
    ]);
    expect(check(table(["Ranking page", "Clicks"], [page("About Us"), "13"]))).toEqual([
      "the Ranking page column names a page by its title or in words. Write its address, such as /ai-agency/ or / for the home page, with the title on hover only (PageLinkCell)",
    ]);
    expect(check(table(["Page", "Clicks"], [`<a class="truncate text-[13px] text-info">/ai-agency/</a>`, "13"]))).toEqual([
      'the Page column\'s address isn\'t small and on one line. Draw it as the kit\'s PageLinkCell: 12px, cut with "…", whole on hover',
    ]);
    expect(check(table(["Page", "Clicks"], [`<a class="truncate">/ai-agency/</a>`, "13"]))).toEqual([
      "the Page column's address isn't a blue link. Draw it as the kit's PageLinkCell: small, blue, one line, opening the page's own screen",
    ]);
    // A row across the whole table (loading, empty, an opened row's detail) isn't a row of cells.
    expect(check(`<table><thead><tr><th>Keyword</th><th>Clicks</th></tr></thead><tbody><tr><td colspan="2"><span class="flex-col">Nothing yet</span></td></tr></tbody></table>`)).toEqual([]);
  });

  test("a board copied from the app, and a chart's score strip, aren't held to the table rule", () => {
    const check = (html) => checkDrawing(html, { kitCss: `${kitCss} ${selectorFor("w-full")}{}`, colours });
    const wide = `<table><thead><tr>${["Keyword", "Clicks", "Impressions", "CTR", "Position", "Pages", "Top page"].map((cell) => `<th>${cell}</th>`).join("")}</tr></thead></table>`;
    // Too many columns. "Impressions" is no fault: the industry's own term (2026-12-15).
    expect(check(wide)).toHaveLength(1);
    // Today's page, copied to be redrawn.
    expect(check(`<!-- copied-from-app: today's words -->\n${wide}`)).toEqual([]);
    // DaysChart's score strip is a CompactList: "Than the day before" heads a readout, not a list.
    expect(check(`<div data-part="compact-list" class="w-full"><table><thead><tr><th>Up or down</th><th>Than the day before</th></tr></thead></table></div>`)).toEqual([]);
  });

  it("refuses a filter that picks one choice, and leaves a picker and a copy of today's page alone", () => {
    const filter = (first) => `<div data-part="filter" data-part-label="Kind"><span>Kind</span><select aria-label="Kind">${first}<option value="news">News</option></select></div>`;
    expect(check(filter(`<option value="">Every kind</option>`))).toEqual([expect.stringContaining(`the "Kind" filter picks one choice`)]);
    expect(check(filter(`<option value="every">All websites</option>`))).toHaveLength(1);
    expect(check(filter(`<option value="2026-11-02">2 November 2026</option>`))).toEqual([]);
    expect(check(`<!-- copied-from-app -->${filter(`<option value="">Every kind</option>`)}`)).toEqual([]);
    // Usage's month menu: "This month" with no value, then the months before. A picker of dates, not a filter.
    const months = `<div data-part="filter" data-part-label="This month"><select aria-label="Month"><option value="">This month</option><option value="2026-11">November 2026</option><option value="2026-10">October 2026</option></select></div>`;
    expect(check(months)).toEqual([]);
  });

  it("refuses a switch on a chart, a table or a form, and leaves a copy of today's page alone", () => {
    // SegmentedChoice as it renders: Sites' SiteViewSwitch is its compact size.
    const segment = (words, on) => `<button type="button" role="radio" aria-checked="${on}" class="text-foreground">${words}</button>`;
    const views = `<div data-part="choice" data-part-label="Show" role="radiogroup" aria-label="Show" class="text-foreground">${segment("Posts", true)}${segment("Local rankings", false)}</div>`;
    expect(check(views)).toEqual([expect.stringContaining(`"Show" is a switch`)]);
    expect(check(`${views}${views.replaceAll("Show", "Where to look")}`)).toHaveLength(2);
    // One drawn by hand, without the group around its buttons.
    expect(check(`<div class="text-foreground">${segment("Google", true)}${segment("Trustpilot", false)}</div>`)).toEqual([expect.stringContaining("a row of buttons picks one choice")]);
    // A drop-down that shows one view at a time passes.
    expect(check(`<div data-part="select"><select aria-label="View"><option value="posts">Posts</option><option value="map">Local rankings</option></select></div>`)).toEqual([]);
    // Today's page, copied to be redrawn.
    expect(check(`<!-- copied-from-app -->${views}`)).toEqual([]);
  });

  it("refuses a row of tick boxes over a chart, and passes them in a drop-down, in a table or alone", () => {
    const tick = (label) => `<label data-part="checkbox" data-part-label="${label}">${label}</label>`;
    const chart = (controls) => `<section><div data-part="chart-card"><div>Added to basket a month</div>${controls}</div><div class="recharts-wrapper"></div></section>`;
    const row = `<div>${tick("Organic Search")}${tick("Direct")}${tick("Email")}</div>`;
    expect(check(chart(row))).toEqual([expect.stringContaining("3 tick boxes in a row over a chart")]);
    // A drop-down drawn open holds them in its panel, and one after it is still seen.
    const open = `<div data-part="filter" data-part-label="Channels"><button>Channels</button><div role="group" aria-label="Channels"><div>${row}</div></div></div>`;
    expect(check(chart(open))).toEqual([]);
    expect(check(chart(`${open}${row}`))).toEqual([expect.stringContaining("3 tick boxes in a row over a chart")]);
    // One box alone is no row, and neither is a table's tick column, or a form's.
    expect(check(chart(tick("Show the usual range")))).toEqual([]);
    expect(check(`${chart("")}<table><tr><td>${tick("Draw / on the chart")}</td></tr><tr><td>${tick("Draw /a/ on the chart")}</td></tr></table>`)).toEqual([]);
    expect(check(row)).toEqual([]);
    expect(check(`<!-- copied-from-app -->${chart(row)}`)).toEqual([]);
  });

  it("refuses a table's search box drawn inside the table's box, and passes one in its own box above it", () => {
    const search = `<div data-part="search"><input placeholder="Search questions…"></div>`;
    const chip = `<div data-part="filter" data-part-label="Show"><button>Show</button></div>`;
    const table = (inside) => `<div data-part="table"><div data-part="table-bar"><h3 data-part-title>Questions</h3></div>${inside}<table></table></div>`;
    expect(check(`<div data-part="table-controls">${search}${chip}</div>${table("")}`)).toEqual([]);
    expect(check(table(`<div>${search}${chip}</div>`))).toEqual([expect.stringContaining("search box sits inside the table's box")]);
    expect(check(`<div>${search}</div><div data-part="chart"></div>${table("")}`)).toEqual([]);
    expect(check(`<!-- copied-from-app -->${table(`<div>${search}</div>`)}`)).toHaveLength(1);
  });
});
