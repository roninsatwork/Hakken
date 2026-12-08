import { describe, expect, test } from "vitest";
import en from "@/messages/en.json";
import { expectEyeHolds } from "@/src/test/eyeHolds";
import { readFixture } from "@/src/test/readFixture";
import { gapsSeen, pageSeen, searchSeen } from "./eyeData/brandRadar";
import { radarSeen } from "./eyeData/visibility";
import { questionSees, sourceWebsiteSees, sourcesSees } from "./eyeData/visibilityRadar";
import { findingWords } from "./findings";
import { pageDataFor } from "./pageData";
import { pageFindings } from "./pageFindings";

/**
 * Brand radar's pages in Generative Search on every period the date menu offers (brand-radar-generative-search-plan-
 * 2026-11-26.md, step 5; AGENTS.md, "What Hakken Sees On A Screen"). Each page's figures are built the way the page
 * builds them and read by its own rules (`own/brandRadar.ts`). Brand radar is read once a month, so each page shows the
 * newest month whatever the dates, and finds the same on every period.
 *
 * Websites AI cites, a question and a website read the Ronins figures Visibility's pages were held to
 * (`roninsVisibilityRest.json`). The Overview, AI Overview gaps, a page and a search read a college's figures, written by
 * hand with every website's name made up (`brandRadarRecords.json`): More Handles' saved month has no month before it to
 * set against, so the Overview's rules find nothing on it.
 */

type Period = "thisWeek" | "lastWeek" | "last2Weeks" | "thisMonth" | "lastMonth" | "last3Months" | "last6Months" | "last12Months";
const PERIODS: readonly Period[] = ["thisWeek", "lastWeek", "last2Weeks", "thisMonth", "lastMonth", "last3Months", "last6Months", "last12Months"];
const RONINS = readFixture("roninsVisibilityRest") as Record<string, never>;
const RECORDS = readFixture("brandRadarRecords") as Record<string, never>;
const HOST = "ronins.example";

const names = en.sites.seesNames;
const kinds = en.generativeSearch.brandRadar.kinds.one as Record<string, string>;
const kindName = (kind: string) => kinds[kind] ?? kind;

/** Each finding in words, as Jev and the writer read them, with the eye held to its promises on the page. */
function said(screen: string, data: unknown): string[] {
  expect(data, `${screen}: the page handed nothing`).toBeTruthy();
  expectEyeHolds(screen, data);
  const lines = pageFindings(screen, pageDataFor(data, screen)).map(findingWords);
  // `SHOW_FINDINGS=1 npx vitest run … --silent=false` prints every page's findings, to read them as a business owner would.
  if (process.env.SHOW_FINDINGS) console.log(`${screen}\n  ${lines.join("\n  ")}`);
  return lines;
}

/** Never guessed money, never a code or a gap where a name should be. */
function expectClean(lines: readonly string[]) {
  for (const line of lines) {
    expect(line, line).not.toMatch(/\$|£|cost|worth|spend|per click|cpc/i);
    expect(line, line).not.toMatch(/undefined|NaN|null|\bYOURS\b|\bRIVAL\b|\bWEBSITE\b/);
  }
}

/** Websites AI cites' list as the page shows it: every website but your own, the counts worked out from it. */
const listed = (answer: { websites: Array<{ kind: string }> }) => ({ ...answer, websites: answer.websites.filter((row) => row.kind !== "YOURS"), seen: { says: [], steps: [] } }) as never;

/** Each page's figures, as the page hands them to its eye. */
const SCREENS: Record<string, unknown> = {
  "generativeSearch.brandRadar": radarSeen(RECORDS.overview, { rivalsNotYou: en.sites.radar.eye.rivalsNotYou }),
  // As the page hands it: the websites it lists, your own left out, so the eye counts what the boxes count.
  "generativeSearch.brandRadarWebsites": sourcesSees(listed(RONINS.radarSources), kindName, { namingYou: names.namingYou, neverBesideYou: names.neverBesideYou, besideRivals: names.besideRivals }),
  "generativeSearch.brandRadarGaps": gapsSeen(RECORDS.gaps),
  "generativeSearch.brandRadarQuestion": questionSees(RONINS.radarQuestion, kindName, HOST, { yourRivals: names.yourRivals }),
  "generativeSearch.brandRadarWebsite": sourceWebsiteSees(RONINS.radarWebsite, kindName, { besideRivals: names.besideRivals, pagesNamingYou: names.pagesNamingYou }),
  "generativeSearch.brandRadarPage": pageSeen(RECORDS.page),
  "generativeSearch.brandRadarSearch": searchSeen(RECORDS.search),
};

/** Each page's headline, as one of its findings says it. */
const HEADLINES: Record<string, RegExp> = {
  "generativeSearch.brandRadar": /^oxford-school\.example: times AI answers name it rose to 300 from 180/,
  "generativeSearch.brandRadarWebsites": /^Websites cited in answers naming you holds 37\.7% of the list's websites\.$/,
  "generativeSearch.brandRadarGaps": /^Searches where the AI Overview cites others: 4 of your searches showing an AI Overview, 57\.1%\.$/,
  "generativeSearch.brandRadarQuestion": /^ronins\.example holds 100% of the list's businesses the answer names\.$/,
  "generativeSearch.brandRadarWebsite": /^reddit\.com: times cited beside you 35, against 101 for Beside your tracked websites\.$/,
  "generativeSearch.brandRadarPage": /^uk homeschooling: 8100 of the monthly searches of the questions it's cited for, 45\.9%\.$/,
  "generativeSearch.brandRadarSearch": /^Your tracked websites: 2 of the websites the AI Overview cites for home schooling uk online, 25%\.$/,
};

describe("Brand radar's seven pages find their headline and four things on every period", () => {
  for (const period of PERIODS) {
    test(period, () => {
      // Brand radar's figures are the newest month's on every period, so each period reads the same figures.
      const read = Object.entries(SCREENS).map(([screen, data]) => [screen, said(screen, data)] as const);
      for (const [screen, lines] of read) {
        expectClean(lines);
        expect(lines.length, `${screen}\n${lines.join("\n")}`).toBeGreaterThanOrEqual(4);
        expect(lines.some((line) => HEADLINES[screen]!.test(line)), `${screen}\n${lines.join("\n")}`).toBe(true);
      }
    });
  }
});

describe("the new rules' other shapes", () => {
  test("AI Overview gaps with no AI Overview anywhere finds nothing rather than guessing", () => {
    expect(said("generativeSearch.brandRadarGaps", gapsSeen({ searches: 2, quotedBefore: null, beforeDay: null, rows: [{ keyword: "a", overview: false, quotesYou: false, quotes: [], position: 3, volume: 10 }] }))).toEqual([]);
  });

  test("a search Google showed no AI Overview for finds nothing", () => {
    expect(said("generativeSearch.brandRadarSearch", searchSeen({ ...(RECORDS.search as object), overview: false } as never))).toEqual([]);
  });

  test("your own page says nothing of your pages cited beside it", () => {
    const lines = said("generativeSearch.brandRadarPage", pageSeen({ ...(RECORDS.page as object), kind: "YOURS" } as never));
    expect(lines.some((line) => /one of your pages too/.test(line)), lines.join("\n")).toBe(false);
  });

  test("a question that didn't name you never counts you among the businesses it names", () => {
    const answer = { question: "uk homeschooling", found: true, volume: 8100, month: "2026-10", tracked: false,
      named: [{ host: "rival.example", you: false, place: 1, page: null }, { host: HOST, you: true, place: null, page: null }],
      pages: [{ url: "https://rival.example/", host: "rival.example", kind: "RIVAL" }] };
    const seen = questionSees(answer, kindName, HOST, { yourRivals: names.yourRivals }) as { question: { businessesNamed: number; yourPlace: number | null }; named: unknown[] };
    expect(seen.question).toMatchObject({ businessesNamed: 1, yourPlace: null });
    expect(seen.named).toHaveLength(1);
  });

  test("a page cited for more questions than the eye keeps counts every one of them", () => {
    const questions = Array.from({ length: 42 }, (_, at) => ({ question: `question ${at}`, volume: 1000 - at, you: null, yourPage: null }));
    const data = pageSeen({ ...(RECORDS.page as object), questions } as never);
    expectEyeHolds("generativeSearch.brandRadarPage", data);
    const found = pageFindings("generativeSearch.brandRadarPage", pageDataFor(data, "generativeSearch.brandRadarPage"));
    const whole = (list: string) => found.find((one) => one.id.includes(`:${list}:`))?.facts.find((fact) => fact.key.endsWith("whole"))?.value;
    // Every question, and every search a month, though the eye keeps only the first 25 rows of a list.
    expect(whole("namedYou")).toBe(42);
    expect(whole("question")).toBe(questions.reduce((sum, row) => sum + row.volume, 0));
  });
});
