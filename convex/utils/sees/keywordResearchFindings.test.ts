import { describe, expect, test } from "vitest";
import { expectEyeHolds } from "@/src/test/eyeHolds";
import { readFixture } from "@/src/test/readFixture";
import {
  RESEARCH_MONEY,
  competitorEye,
  competitorsEye,
  keywordEye,
  listEye,
  listsEye,
  lookUpEye,
  pastEye,
  researchNamesFrom,
} from "./eyeData/keywordResearch";
import { findingWords, type Finding } from "./findings";
import { pageDataFor } from "./pageData";
import { pageFindings } from "./pageFindings";
import { englishWords } from "./serverWords";

/**
 * Keyword research's seven pages, their eye on saved figures (keyword-research-ask-hakken-plan-2026-12-03.md). The figures
 * are Ronins' own website's as the dev deployment held them on 3 December 2026, read through the pages' own queries
 * (`roninsKeywordResearch.json`), with the website named acme-agency.test, as the builders' own domain is kept out of the
 * code. Dev held no research lists, so the fixture's two lists are made from those same lookups.
 *
 * Keyword research has no date menu: a lookup is read as it was bought, so each page is tested once, on what it holds.
 * Each page hands the eye what it draws, through the builders it draws with (`eyeData/keywordResearch.ts`), and the eye's
 * own rules (`own/keywordResearch.ts`) find what stands out. Never money: no figure handed over is a cost.
 */

const fixture = readFixture("roninsKeywordResearch");
const names = researchNamesFrom(englishWords("keywordResearch"), englishWords("sites.common.intents"));

function said(screen: string, data: unknown): { findings: Finding[]; words: string } {
  expectEyeHolds(screen, data);
  const findings = pageFindings(screen, pageDataFor(data, screen));
  return { findings, words: findings.map(findingWords).join("\n") };
}

/** Every key in a value, at any depth. */
function keysOf(value: unknown, into = new Set<string>()): Set<string> {
  if (Array.isArray(value)) for (const item of value) keysOf(item, into);
  else if (value && typeof value === "object") {
    for (const [key, inner] of Object.entries(value as Record<string, unknown>)) {
      into.add(key);
      keysOf(inner, into);
    }
  }
  return into;
}

/** Never money, in the figures handed over or in what the eye says of them. */
function noMoney(data: unknown, words: string) {
  const keys = keysOf(data);
  expect(RESEARCH_MONEY.filter((key) => keys.has(key))).toEqual([]);
  expect(words).not.toMatch(/£|\$|€|\bcost|\bcredits?\b|\bworth\b/i);
}

const lookUp = () => lookUpEye(fixture.pastLookups, fixture.researchLists, names);
const past = () => pastEye(fixture.pastLookups, names);
const keyword = () => keywordEye(fixture.lookupOverview, names);
const competitors = () => competitorsEye(fixture.competitorStarts, fixture.website);
const competitor = () => competitorEye(fixture.competitorGap, names);
const lists = () => listsEye(fixture.researchLists);
const list = () => listEye(fixture.researchList, names);

describe("Keyword research's eye, on Ronins' saved figures", () => {
  test("Look up: the keyword with most of the searches, an easy keyword not on Google's first page, and the best position", () => {
    const data = lookUp();
    expect(data).toMatchObject({ lookups: 5, lists: 2, totalVolume: 10_560 });
    expect(data.rows.map((row) => row.name)).toEqual(["ai agency london", "ai agency", "mobile app developer london", "mobile app developer lodnon", "app developer london"]);
    const { findings, words } = said("visibility.researchLookUp", data);
    noMoney(data, words);
    expect(words).toContain("ai agency holds 93.8% of the list's monthly searches.");
    // 0 against an average KD of 21.8 (0, 26, 31 and 30), and acme-agency.test is at 54.
    expect(words).toContain("ai agency london: how hard it is to rank for 0, against 21.8 on average across the list.");
    expect(words).toContain("mobile app developer london: place in search results 27, against 40.5 on average across the list.");
    expect(findings.map((one) => one.score)).toEqual([...findings.map((one) => one.score)].sort((left, right) => right - left));
  });

  test("Past lookups: its four boxes over every lookup, and the same findings over the table", () => {
    const data = past();
    expect(data).toMatchObject({ lookups: 5, onPageOne: 0, notInTop100: 2, easy: 2 });
    // A lookup Google gave no figures for stays in the table, named as the page names it.
    expect(data.rows.find((row) => row.name === "mobile app developer lodnon")).toMatchObject({ state: "not found", volume: null });
    expect(data.rows.find((row) => row.name === "ai agency")).toMatchObject({ intent: "Navigational", country: "United Kingdom" });
    const { words } = said("visibility.researchPast", data);
    noMoney(data, words);
    expect(words).toContain("ai agency holds 93.8% of the list's monthly searches.");
  });

  test("A keyword's page: the website against the competitor just above it, its busiest month, and Google's top result", () => {
    const data = keyword();
    expect(data).toMatchObject({ keyword: "mobile app developer london", volume: 480, difficulty: 31, intent: "Commercial", website: "acme-agency.test", position: 27 });
    // Where each tracked competitor sits for it in Google's top 100, from the lookup's first purchase.
    expect(data.competitors).toEqual([
      { name: "chilliapple.co.uk", position: 6 },
      { name: "lightflows.co.uk", position: null, notInTop100: true },
      { name: "pixelfield.co.uk", position: 2 },
      { name: "plugandplaydesign.co.uk", position: null, notInTop100: true },
    ]);
    expect(data.months).toHaveLength(12);
    expect(data.top).toHaveLength(5);
    // Google's words never reach the eye: no result's title.
    expect(keysOf(data).has("title")).toBe(false);
    const { words } = said("visibility.researchKeyword", data);
    noMoney(data, words);
    expect(words).toContain("acme-agency.test: place in search results 27, against 6 for chilliapple.co.uk.");
    // Searched most in October 2025 of its last 12 months, and pixelfield.co.uk's page gets most of the top five's visitors.
    expect(words).toContain("Oct 2025: monthly searches 880, against 488 on average across the list.");
    expect(words).toContain("pixelfield.co.uk: 428 of the estimated visitors from Google that Google's top five get, 80.8%.");
  });

  test("A keyword no competitor is placed for says nothing of competitors", () => {
    const data = keywordEye(fixture.lookupOverviewNoCompetitorPlaced, names);
    const { findings, words } = said("visibility.researchKeyword", data);
    noMoney(data, words);
    expect(findings.filter((one) => one.id.includes(":competitors:"))).toEqual([]);
  });

  test("Competitors: the competitor ranking for most keywords and the one ranking for fewest, against the group's average", () => {
    const data = competitors();
    expect(data).toMatchObject({ website: "acme-agency.test", competitors: 4 });
    const { findings, words } = said("visibility.researchCompetitors", data);
    noMoney(data, words);
    // 1,517, 675, 1,293 and 861: an average of 1,086.5.
    expect(words).toContain("chilliapple.co.uk: searches ranked for 1517, against 1087 on average across the list.");
    expect(words).toContain("lightflows.co.uk: searches ranked for 675, against 1087 on average across the list.");
    expect(findings).toHaveLength(2);
  });

  test("A competitor's page: the gap keyword bringing it most visitors, the most searched and the best chance", () => {
    const data = competitor();
    expect(data).toMatchObject({ website: "acme-agency.test", competitor: "chilliapple.co.uk", keywords: 1517, contentGap: 563, gapTraffic: 3660 });
    // The most searched first, as the page opens.
    const volumes = data.rows.map((row) => row.volume ?? -1);
    expect(volumes).toEqual([...volumes].sort((left, right) => right - left));
    const { findings, words } = said("visibility.researchCompetitor", data);
    noMoney(data, words);
    expect(findings.length, words).toBeGreaterThanOrEqual(3);
    expect(findings[0].kind, words).toBe("holdsMost");
    expect(words).toContain("development websites: 122 of the estimated visitors from Google its content gap brings it, 3.3%.");
    expect(words).toContain("development websites: monthly searches 8100, against 290 on average across the list.");
  });

  test("A competitor's page as the reader left its table: findings over the rows shown", () => {
    const shown = fixture.competitorGap.rows.filter((row: { keyword: string }) => row.keyword.includes("app"));
    const data = competitorEye(fixture.competitorGap, names, shown);
    expect(data).toMatchObject({ contentGap: 563, shown: shown.length });
    expect(data.rows.every((row) => row.name.includes("app"))).toBe(true);
    said("visibility.researchCompetitor", data);
  });

  test("Research lists: the list holding most of every list's searches", () => {
    const data = lists();
    expect(data).toMatchObject({ lists: 2, keywords: 6, tracked: 2 });
    const { words } = said("visibility.researchLists", data);
    noMoney(data, words);
    expect(words).toContain("London app and AI holds 51.4% of the list's monthly searches.");
  });

  test("A list's page: its boxes, then each keyword with whether it's worth it, in the page's words", () => {
    const data = list();
    expect(data).toMatchObject({ list: "London app and AI", website: "acme-agency.test", keywords: 4, tracked: 1, volume: 10_560, improveYourPage: 2 });
    expect(data.rows.find((row) => row.name === "ai agency london")).toMatchObject({ verdict: "Improve your page", page: "acme-agency.test/ai-consultancy/", tracked: true });
    const { words } = said("visibility.researchList", data);
    noMoney(data, words);
    expect(words).toContain("ai agency holds 93.8% of the list's monthly searches.");
    expect(words).toContain("ai agency london: how hard it is to rank for 0, against 21.8 on average across the list.");
  });
});

describe("what Keyword research hands over is never money", () => {
  test.each([
    ["Look up", lookUp],
    ["Past lookups", past],
    ["a keyword's page", keyword],
    ["Competitors", competitors],
    ["a competitor's page", competitor],
    ["Research lists", lists],
    ["a list's page", list],
  ])("%s", (_page, build) => {
    // The page's read holds what a lookup cost and what a click costs advertisers; the builders hand neither over.
    const keys = keysOf(build());
    expect(RESEARCH_MONEY.filter((key) => keys.has(key))).toEqual([]);
  });

  test("the fixture's reads do hold money, so the test above proves the builders leave it behind", () => {
    const keys = keysOf(fixture.lookupOverview);
    expect(keys.has("costUsd") && keys.has("cpc")).toBe(true);
  });
});
