import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";
import { lookOutline } from "./test/lookOutline";

/**
 * Approved looks stay held (docs/plans/active/design-drift-plan.md, D4).
 *
 * A look test renders an approved screen and compares its outline — its kit
 * parts top to bottom, their titles, its tables' headings — with the file
 * saved beside the plan's approved drawing, `docs/plans/assets/<plan>/look/`.
 * This holds the machinery: the kit keeps its part markers, every saved look
 * has a test that reads it, and every approved Search Console board has one.
 */

const root = process.cwd();
const ASSETS = path.join(root, "docs/plans/assets");

function filesUnder(dir: string, match: RegExp): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) return name === "node_modules" ? [] : filesUnder(full, match);
    return match.test(name) ? [full] : [];
  });
}

const lookFiles = readdirSync(ASSETS).flatMap((plan) => {
  const dir = path.join(ASSETS, plan, "look");
  try {
    return readdirSync(dir).filter((name) => name.endsWith(".txt")).map((name) => ({ plan, board: name.replace(/\.txt$/, "") }));
  } catch {
    return [];
  }
});
const lookTests = filesUnder(path.join(root, "src"), /Look\w*\.test\.tsx$/).map((file) => readFileSync(file, "utf8"));

describe("approved looks", () => {
  test("every part of the screen kit keeps its marker", () => {
    const parts: Record<string, string[]> = {
      "PageHeader.tsx": ['data-part="page-header"', 'data-part="detail-header"', 'data-part="primary-action"'],
      "DetailLayout.tsx": ['data-part="record-header"'],
      "DetailTabs.tsx": ['data-part="tabs"'],
      "Figure.tsx": ['data-part="figure"', 'data-part="figures"'],
      "ChartCard.tsx": ['data-part="chart-card"'],
      "Notice.tsx": ['data-part="notice"'],
      "Table.tsx": ['data-part="table"', 'data-part="search"'],
      "TableBar.tsx": ['data-part="table-bar"'],
      "TableControls.tsx": ['data-part="search"', 'data-part="filter"'],
      // A chip names its choice as a labelled drop-down ("select") or a filter, by whether it says what it shows (17 December 2026).
      "Select.tsx": ['data-part={named ? "select" : "filter"}', 'data-part="select"'],
      "TitleSwitch.tsx": ['data-part="title-switch"'],
      "SettingsCard.tsx": ['data-part="settings-card"'],
      "HakkenSeesEye.tsx": ['data-part="sees-eye"'],
      "HakkenSees.tsx": ['data-part="sees-bubble"'],
      "ConversionsMap.tsx": ['data-part="conversions-map"'],
      "ConversionsByKindChart.tsx": ['data-part="conversions-by-kind"'],
      "ConversionsOverTimeChart.tsx": ['data-part="conversions-over-time"'],
      "Tooltip.tsx": ['data-part="tooltip"'],
      "CompactList.tsx": ['data-part="compact-list"'],
      "SaveControls.tsx": ['data-part="save"'],
      "DownloadButton.tsx": ['data-part="download"'],
      // The two chart parts that replaced Visibility's hand-drawn rings and moves grid (2 December 2026).
      "Ring.tsx": ['data-part="ring"'],
      "FromToGrid.tsx": ['data-part="from-to-grid"'],
    };
    const missing = Object.entries(parts).flatMap(([file, markers]) => {
      const source = readFileSync(path.join(root, "src/ui/components/screens", file), "utf8");
      return markers.filter((marker) => !source.includes(marker)).map((marker) => `${file}: ${marker}`);
    });
    expect(missing).toEqual([]);
  });

  test("every saved look has a look test that reads it", () => {
    const orphans = lookFiles.filter(({ plan, board }) => !lookTests.some((source) => source.includes(`"${plan}"`) && source.includes(`"${board}"`)));
    expect(orphans).toEqual([]);
  });

  test("every approved Search Console board has a saved look", () => {
    const canvas = JSON.parse(readFileSync(path.join(ASSETS, "search-console-redesign/canvas.json"), "utf8")) as { boards: Record<string, unknown> };
    const boards = Object.keys(canvas.boards).map((file) => file.replace(/\.dc\.html$/, ""));
    const saved = new Set(lookFiles.filter((look) => look.plan === "search-console-redesign").map((look) => look.board));
    // A board approved again in a later plan keeps its look there: Google updates with What Hakken sees and
    // Volatility (search-console-volatility-plan.md §2.2); Tracked keywords and Tracked pages as Way 1
    // (search-console-tracked-way-1-plan-2026-11-18.md); Position bands as Way 3 (search-console-position-bands-way-3-plan-2026-11-19.md).
    const redrawn: Record<string, string> = {
      Updates: "search-console-volatility", TrackedKeywords: "search-console-tracked-way-1", TrackedPages: "search-console-tracked-way-1",
      Bands: "search-console-position-bands-way-3", LowCtr: "search-console-shown-but-not-clicked-way-2",
      // Keyword cannibalisation as Way 3 (search-console-keyword-cannibalisation-way-3-plan-2026-11-20.md).
      Competing: "search-console-keyword-cannibalisation-way-3",
      // Brand and non-brand as Way 1, Click rate by position and Rich results as Way 3 (search-console-breakdowns-plan-2026-11-20.md).
      Brand: "search-console-breakdowns", CtrCurve: "search-console-breakdowns", Appearance: "search-console-breakdowns",
    };
    const savedLater = (board: string) => lookFiles.some((look) => look.plan === redrawn[board] && look.board === board);
    // A board whose screen was dropped keeps its place on the dated canvas but has no screen to look like: Wins and
    // losses (Anthony, 2026-11-19: "Yes, drop it"), as Keywords sorted by Up or down lists the same; Almost there
    // (2026-11-20: "lets remove almost there from the menu"), as Position bands lists the same; Missed demand (the same day:
    // "Yes, take it out"), as Keywords and Keyword research show the same; By page classification (the same day: "Yes, take
    // it out"), as Classifications shows the same; Real against estimated (the same day: "lets take out thi spage too please");
    // Visibility's Your pages (2026-11-30: "Remove both"), as Search Console's Indexing and Pages show the same; Visibility's
    // Tracked fan-out queries (2026-11-30: "Delete the whole section"), as Generative Search's Fan-out queries shows the same.
    const dropped = new Set(["Moves", "Almost", "Demand", "Types", "Estimates", "YourPages", "TrackedFanOut"]);
    expect(boards.filter((board) => !saved.has(board) && !savedLater(board) && !dropped.has(board))).toEqual([]);
  });

  test("the outline reads parts in order, nested, with titles and headings but no data", () => {
    document.body.innerHTML = `
      <div data-part="detail-header"><a data-part="back" data-part-label="Keywords">← Keywords</a>
        <div data-part="page-header"><h1 data-part-title>ai agency</h1></div></div>
      <div data-part="figures"><div data-part="figure"><div data-part-title>Clicks</div><div>1,284</div></div></div>
      <div data-part="filter" data-part-label="Intent"><span>Intent: Commercial</span></div>
      <div data-part="search"><input placeholder="Search keywords…" value="ai"></div>
      <section data-part="settings-card"><h2 data-part-title>Its pages · 12</h2></section>
      <div data-part="table"><div data-part="table-bar"><span>4,120 keywords</span></div>
        <table><thead><tr><th></th><th>rival-one.test</th><th>rival-two.test</th></tr>
          <tr><th>Keyword</th><th>Position</th><th>Traffic</th><th>Position</th><th>Traffic</th></tr></thead>
        <tbody><tr><td>ai agency</td><td><div data-part="select" data-part-label="Classification of /ai/"></div></td></tr></tbody></table>
      </div>`;
    expect(lookOutline(document.body)).toBe([
      "detail-header",
      "  back: Keywords",
      "  page-header: ‹the record's name›",
      "figures",
      "  figure: Clicks",
      "filter: Intent",
      "search: Search keywords…",
      "settings-card: Its pages · #",
      "table: Keyword | (Position | Traffic) for each",
      "  table-bar",
    ].join("\n"));
  });
});
