import { describe, expect, test } from "vitest";
import { expectEyeHolds } from "@/src/test/eyeHolds";
import { readFixture } from "@/src/test/readFixture";
import { SOURCES_DRAWN, othersAverage, pageSourceEyeData, sourcesDrawn, type PageSource } from "../eyeData/googleAnalyticsPageSource";
import { findingWords } from "../findings";
import { pageDataFor } from "../pageData";
import { pageFindings } from "../pageFindings";

/** One source of a page's visits, on a shop's home page as saved on 18 December 2026, on every period the Dates menu offers. */
const SAVED = readFixture("moreHandlesHomeSources") as unknown as Record<string, PageSource[]>;
const SCREEN = "googleAnalytics.pageSource";
const WORDS = { name: "Google ad", names: { others: "The others", allVisits: "All visits that started here", allConversions: "All their conversions", pages: "Pages seen", read: "Read any page", back: "Came back" } };
const PAID = "Paid Search\u001fGoogle";
const DIRECT = "Direct\u001f(direct)";
const said = (sources: PageSource[], key: string) => pageFindings(SCREEN, pageDataFor(pageSourceEyeData(sources, key, WORDS), SCREEN)).map(findingWords);

describe("one source of a page's visits finds at least four things on every period the date menu offers", () => {
  test.each(Object.keys(SAVED))("%s", (period) => {
    for (const key of [PAID, DIRECT]) {
      expectEyeHolds(SCREEN, pageDataFor(pageSourceEyeData(SAVED[period], key, WORDS), SCREEN) as never);
      const words = said(SAVED[period], key);
      expect(words.length, words.join("\n")).toBeGreaterThanOrEqual(4);
      expect(words[0]).toMatch(/^Google ad: \d+ of All visits that started here/);
    }
  });
});

describe("what it says, and what it won't", () => {
  test("November's paid visits beside the page's other sources, and never a move: no dates before are kept", () => {
    const words = said(SAVED.lastMonth, PAID).join("\n");
    expect(words).toContain("Google ad: 756 of All visits that started here, 22.5%.");
    expect(words).toContain("Google ad: pages a visit 11.4, against");
    expect(words).not.toMatch(/span before|up |down /);
  });

  test("a share read to the end that's held at 100% is never set beside another", () => {
    expect(SAVED.lastMonth.find((row) => row.key === PAID)?.read).toBe(1);
    expect(said(SAVED.lastMonth, PAID).join("\n")).not.toContain("scrolled to the bottom");
  });

  test("an only source has no others to stand beside, and one that sent nobody is null", () => {
    const own = SAVED.lastMonth.filter((row) => row.key === PAID);
    expect(pageSourceEyeData(own, PAID, WORDS)).not.toHaveProperty("otherSources");
    expect(pageSourceEyeData(SAVED.lastMonth, "Email\u001fnobody", WORDS)).toBeNull();
    expect(pageSourceEyeData(undefined, PAID, WORDS)).toBeUndefined();
  });

  test("the others are weighed by their visits, and one with no figure is left out", () => {
    const row = (key: string, visits: number, pages: number | null) => ({ key, channel: "Referral", source: key, name: key, visits, pages, time: null, read: null, back: null, conversions: 0, value: 0, fewVisits: false });
    const rows = [row("own", 50, 9), row("big", 90, 2), row("small", 10, 12), row("none", 500, null)];
    expect(othersAverage(rows, "own", (one) => one.pages)).toBe(3);
    expect(othersAverage(rows, "own", (one) => one.time)).toBeNull();
  });

  test("the bars hold the busiest ten, and always this one", () => {
    const quiet = [...SAVED.lastMonth].sort((left, right) => left.visits - right.visits)[0];
    const drawn = sourcesDrawn(SAVED.lastMonth, quiet.key);
    expect(drawn).toHaveLength(SOURCES_DRAWN);
    expect(drawn.at(-1)?.key).toBe(quiet.key);
    expect(sourcesDrawn(SAVED.lastMonth, DIRECT)[0].key).toBe(DIRECT);
  });
});
