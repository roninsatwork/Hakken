import path from "path";
import { describe, expect, test } from "vitest";
import { OWN_FINDINGS } from "@/convex/utils/sees/pageOwnFindings";
import { SEES_SCREENS } from "@/convex/utils/sees/screens";
import { readRepoFile, relativePath, repoRoot, walkFiles } from "./test/driftUtils";

/**
 * No page's eye is called done when it isn't (ask-hakken-every-chart-page-plan-2026-11-03.md, shared work 10; Anthony,
 * 2026-11-03: "this is the 3rd or 4th time of asking and each time we fail", "please add this to your tests and your
 * rules"). Once "done" meant the eye opened; the general rules spoke on 154 pages and found trivia. Now:
 *
 * - every page with rules of its own has a true screen entry — what it is, its parts top to bottom, and what it never
 *   talks about — so the writer is told the page as it is;
 * - every page with rules of its own is tested on saved figures (a fixture under `src/test/fixtures/`), by its key, in
 *   a test of every period its date menu offers;
 * - every page in the eye's screen list has rules of its own, or is named below as still to do. That list may only
 *   shrink: a page gets its own rules and leaves it, never the other way, and a new page comes with its own.
 */

/**
 * Pages in the eye's screen list without rules of their own yet, 3 November 2026: list and setting screens the plan's
 * audit did not count as chart pages (each gets its own rules with its redo), and the families whose pages share one
 * rule set (`googleAnalytics.event:` keeps the Conversions rules, `findings.ts`). Only shrinks.
 */
const STILL_TO_DO = new Set([
  // Kept by the Conversions screens' own rules in `findings.ts`, not `OWN_FINDINGS`.
  "googleAnalytics.conversions", "googleAnalytics.event:", "googleAnalytics.event",
  // Google Analytics' older keys and screens outside the plan's nine.
  "googleAnalytics.channels", "googleAnalytics.channel", "googleAnalytics.landingPage",
  // Search Console's list screens outside the plan's ten.
  // Keywords left on 17 November 2026 with its redo (search-console-keywords-way-2-plan-2026-11-17.md), and Pages the same
  // day with its own (search-console-pages-way-1-plan-2026-11-17.md).
  // Countries and devices left on 18 November 2026 with its redo (search-console-countries-and-devices-way-1-plan-2026-11-18.md),
  // and Indexing the same day with its own (search-console-indexing-v1-plan-2026-11-18.md). Tracked keywords and Tracked pages
  // left the same day with theirs (search-console-tracked-way-1-plan-2026-11-18.md).
  // Almost there ("searchConsole.almost") left on 20 November 2026: taken out of the menu, as Position bands lists the same.
  "searchConsole.record",
  // Missed demand ("searchConsole.demand") left the same day: taken out of the menu, as Keywords and Keyword research show the same.
  // By page classification ("searchConsole.types") and Real against estimated ("searchConsole.estimates") left on 20 November
  // 2026: taken out of the menu, as Classifications and Pages show the same.
  // Rich results ("searchConsole.appearance") left on 20 November 2026 with its redo (search-console-breakdowns-plan-2026-11-20.md).
  // Keyword cannibalisation ("searchConsole.competing") left on 20 November 2026 with its redo (search-console-keyword-cannibalisation-way-3-plan-2026-11-20.md).
  // Wins and losses ("searchConsole.moves") left on 19 November 2026: dropped, as Keywords sorted by Up or down lists the same.
  // Shown but not clicked ("searchConsole.lowCtr") left on 20 November 2026 with its redo (search-console-shown-but-not-clicked-way-2-plan-2026-11-20.md).
  // Visibility's screens outside the plan's thirty-one. A square of Position bands ("visibility.keywordsBandsMoved") and Your
  // pages ("visibility.yourPages") left on 22 November 2026 with their own rules (own/visibilityBandsAndPages.ts).
  // A page's own screen ("visibility.pageRecord") left on 27 November 2026 with Way 3 (visibility-top-pages-and-page-detail-plan-2026-11-27.md).
  // Paid keywords ("visibility.paidKeywords") left on 30 November 2026 with Paid search (paid-search-removal-2026-11-30.md).
  // Insights' four ("insights.trackRecord", "insights.experiments", "insights.findingsSection", "insights.strategyService")
  // left on 4 December 2026 with the section (insights-removal-2026-12-04.md).
]);
/** The list's size: lower it as pages leave, never raise it. */
const STILL_TO_DO_MOST = 7;

/**
 * Pages that show no one website's own figures, and so carry no eye (Anthony, 2026-11-03: "We dont need the eye on non
 * website data related pages", then "Agree"): the websites lists, settings, drafts, the reports list, Clarity's
 * recordings. None may come back into the eye's screen list. Tracking health left the list on 12 December 2026: its eye
 * says what to do about a check, now the fixed line is off the page (advice-in-ask-hakken-2026-12-12.md).
 *
 * The Reading room's two pages, a News story's and a Helpful content article's, carry an eye since 12 December 2026
 * ("readingRoom.story", "readingRoom.article"), though they hold no website's figures: "What it means for you" came off them,
 * and the eye writes it for the company's own website when pressed (Anthony: "News in the eye"; the same plan, question 5).
 */
const NO_EYE = [
  "googleAnalytics.websites", "searchConsole.websites", "bing.websites", "clarity.websites", "visibility.websites",
  "insights.sources", "visibility.draft", "insights.reports", "clarity.recordings",
];

/** The tests of every period: each test under `convex/utils/sees/` that reads saved figures. */
function periodTests(): Array<{ file: string; text: string }> {
  return walkFiles(path.join(repoRoot, "convex/utils/sees"), new Set([".ts"]))
    .filter((file) => file.endsWith(".test.ts"))
    .map((file) => ({ file: relativePath(file), text: readRepoFile(relativePath(file)) }))
    .filter((one) => one.text.includes("readFixture("));
}

describe("every chart page's eye, done only when it is", () => {
  const own = Object.keys(OWN_FINDINGS);

  test("a page with rules of its own has a true screen entry: what it is, its parts, what it never talks about", () => {
    const thin = own.filter((key) => {
      const entry = SEES_SCREENS[key];
      return !entry || !entry.about || (entry.parts ?? []).length === 0 || (entry.never ?? []).length === 0;
    });
    expect(thin, "Give each its own entry in convex/utils/sees/screens.ts, with `parts` top to bottom and `never`.").toEqual([]);
  });

  test("saved figures are read when a test runs, never imported as JSON: the type check would build a type for every value", () => {
    const imported = walkFiles(path.join(repoRoot, "convex"), new Set([".ts"])).concat(walkFiles(path.join(repoRoot, "src"), new Set([".ts", ".tsx"])))
      .map((file) => relativePath(file))
      .filter((file) => file !== "src/ask-hakken-chart-pages-drift.test.ts" && /from "[^"]*test\/fixtures\/[^"]*\.json"/.test(readRepoFile(file)));
    expect(imported, "Use readFixture (src/test/readFixture.ts).").toEqual([]);
  });

  test("a page with rules of its own is tested on saved figures, by its key, in a test of every period", () => {
    const tests = periodTests();
    const untested = own.filter((key) => !tests.some((one) => one.text.includes(`"${key}"`)));
    expect(untested, "Test each on a fixture of saved figures for every period its date menu offers (see pageFindingsPeriods.test.ts).").toEqual([]);
  });

  test("every test of every period also holds its pages' eye to its promises", () => {
    // eye-code-first-brief-plan-2026-11-07.md, "Tests that stop the eye drifting": where a test works out a page's findings on
    // saved figures, it checks the eye too (`src/test/eyeHolds.ts`), so every page with saved figures is held on every date:
    // every row its findings name kept in the writer's brief, the brief under its page's most, every figure key the writer is
    // handed one the checker knows, and no finding saying what its page never talks about.
    const unchecked = periodTests().filter((one) => one.text.includes("pageFindings(") && !one.text.includes("expectEyeHolds(")).map((one) => one.file);
    expect(unchecked, "Call expectEyeHolds(screen, data) where the test works out a page's findings.").toEqual([]);
  });

  test("a page that shows no one website's own figures has no eye", () => {
    // The Google Analytics and Visibility ones leave the screen list with their builds (STILL_TO_DO until then).
    const back = NO_EYE.filter((key) => SEES_SCREENS[key] && !STILL_TO_DO.has(key));
    expect(back, "Take its eye off: it shows no one website's figures.").toEqual([]);
  });

  test("every page in the eye's screen list has rules of its own, or is still to do, and that list only shrinks", () => {
    const keys = Object.keys(SEES_SCREENS);
    const missing = keys.filter((key) => !OWN_FINDINGS[key] && !STILL_TO_DO.has(key));
    expect(missing, "Write the page's own rules in convex/utils/sees/own/<section>.ts.").toEqual([]);
    // A page that has its own rules now leaves the list; one no longer in the screen list goes too.
    const stale = [...STILL_TO_DO].filter((key) => OWN_FINDINGS[key] || !SEES_SCREENS[key]);
    expect(stale, "Take these off STILL_TO_DO and lower STILL_TO_DO_MOST.").toEqual([]);
    expect(STILL_TO_DO.size).toBeLessThanOrEqual(STILL_TO_DO_MOST);
  });
});
