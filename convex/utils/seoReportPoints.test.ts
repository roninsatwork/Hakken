import { describe, expect, it } from "vitest";
import { assembleBody, EMPTY_ANALYTICS, EMPTY_SEARCH, reportDates, reportWeeks, type SeoReportBody } from "./seoReportShape";
import { auditSpeaks } from "./seoReportFair";
import { dayWords, MOST_POINTS, openingOf, pickPoints, reportPoints, type PointRows, type ReportPoint } from "./seoReportPoints";
import { summaryAge } from "./seoReportSummary";
import { writingFaults } from "./writingRules";
import { CRAWL_ISSUES } from "../siteCrawl";
import { englishWords } from "./sees/serverWords";
import type { Id } from "../_generated/dataModel";

const dates = reportDates("2026-12-04");

/** A report gathered for example.co.uk, with a figure in every part the summary reads. */
function gathered(): SeoReportBody {
  return assembleBody(
    { companyId: "c" as Id<"companies">, companyWebsiteId: "h" as Id<"companyWebsites">, websiteId: "w" as Id<"websites">, host: "example.co.uk", dates, weeks: reportWeeks(dates.to) },
    {
      ...EMPTY_SEARCH,
      connected: true,
      searchConsoleTo: "2026-12-01",
      clicks: { now: 420, before: 380 },
      volatility: [{ day: "2026-11-10", score: 6.2, up: 3, down: 3.2 }, { day: "2026-11-11", score: 2, up: 1, down: 1 }, { day: "2026-09-01", score: 9, up: 4, down: 5 }],
      pagesMoved: { up: 12, down: 5, biggestRise: { page: "/services", by: 35 }, weeks: [], lines: [] },
      keywordsMoved: { won: 30, lost: 9, steps: [] },
      quickWins: { count: { now: 64, before: 50 }, weeks: [] },
      trackedPages: { pages: 6, clicks: { now: 90, before: 100 }, weeks: [], lines: [] },
    },
    {
      ...EMPTY_ANALYTICS,
      connected: true,
      organicVisits: { now: 1500, before: 1200 },
      conversions: { now: 40, before: 44 },
      leads: { conversions: { now: 40, before: 44 }, rate: 2.7, topChannel: { name: "Organic Search", conversions: 22 }, weeks: [], channels: [] },
    },
    {
      aiSearches: true,
      namedInAi: { now: 8, before: 7 },
      leaderboards: [
        { host: "example.co.uk", isYou: true, domainRank: 30, traffic: 900, top3: 41, aiOverview: 2 },
        { host: "rival.co.uk", isYou: false, domainRank: 45, traffic: 1200, top3: 20, aiOverview: 5 },
        { host: "other.co.uk", isYou: false, domainRank: 10, traffic: 300, top3: null, aiOverview: null },
      ],
      aiAnswers: { questions: 10, named: { now: 8, before: 7 }, mostNamed: { engine: "chatgpt", questions: 5 }, checks: [] },
      rows: [],
    },
    {
      clarity: true,
      siteHealth: { score: { now: 96, before: 95 }, problems: 23, notIndexed: 0, audits: [] },
      reading: { visits: { now: 1186, before: null }, scroll: { now: 38.1, before: null }, broke: { now: 5, before: null }, byDay: [], busiest: [] },
      coreUpdates: [],
      rows: [],
    },
  );
}

const rows = (over: Partial<PointRows> = {}): PointRows => ({
  pages: [{ part: "pages", page: "/guide/", clicks: 40, before: 95 }, { part: "pages", page: "/services/", clicks: 60, before: 25 }, { part: "pages", page: "/small/", clicks: 3, before: 5 }],
  trackedPages: [{ part: "trackedPages", page: "/services/", clicks: 60, before: 25, shown: 900 }],
  quickWins: [{ part: "quickWins", keyword: "door handles", position: 8.6, shown: 900, clicks: 0 }, { part: "quickWins", keyword: "door handle", position: 9, shown: 700, clicks: 3 }, { part: "quickWins", keyword: "brass hinges", position: 5, shown: 20, clicks: 0 }],
  channels: [{ part: "channels", channel: "Organic Search", conversions: 22, before: 40, visits: 900 }, { part: "channels", channel: "Paid Search", conversions: 90, before: 10, visits: 900 }, { part: "channels", channel: "Email", conversions: 4, before: 1, visits: 20 }],
  questions: [{ part: "questions", question: "Who sells door handles?", named: 0, asked: 10, namedBefore: 0, askedBefore: 10 }],
  readPages: [],
  problems: [{ problem: "broken_links", pages: 4, explain: "These pages link to pages that don't work.", severity: 0 }, { problem: "no_title", pages: 1, explain: "These pages have no title.", severity: 0 }],
  reasons: [{ reason: "Alternate page with proper canonical tag", pages: 2000 }, { reason: "Crawled - currently not indexed", pages: 36 }],
  ...over,
});
const said = (body: SeoReportBody, over: Partial<PointRows> = {}) => reportPoints(body, rows(over), []).map((point) => point.says).join("\n");

describe("the opening", () => {
  it("names the report's dates and which way each box went, never the boxes' figures", () => {
    expect(openingOf(gathered())).toBe(`From ${dayWords(dates.from)} to ${dayWords(dates.to)}, you had more visits from search engines than in the 30 days before. You had more Google clicks and fewer conversions.`);
  });

  it("calls a move under 2% about the same, and says nothing of a figure with nothing before it", () => {
    const body = gathered();
    const still: SeoReportBody = { ...body, summary: { ...body.summary, organicVisits: { now: 1001, before: 1000 }, clicks: { now: 5, before: null }, conversions: null } };
    expect(openingOf(still)).toContain("you had about as many visits from search engines as in the 30 days before.");
    expect(openingOf(still)).not.toContain("clicks");
  });
});

describe("the points", () => {
  it("says what each figure counts and what it is set against, in plain words", () => {
    const points = reportPoints(gathered(), rows(), [{ title: "November 2026 core update", startedOn: "2026-11-10", finishedOn: null, announced: false }]);
    const says = points.map((point) => point.says);
    expect(says).toContain("Conversions from search engines fell to 22, from 40 in the 30 days before.");
    expect(says).toContain("Your page /guide/ got 40 Google clicks, down from 95 in the 30 days before.");
    expect(says).toContain("Your tracked page /services/ got 60 Google clicks, up from 25 in the 30 days before.");
    expect(says).toContain("Google showed you 900 times for \"door handles\", at about number 9. That brought no clicks.");
    expect(says).toContain("Google started its November 2026 core update on 10 November, and it is still going. A core update changes how Google picks the pages it shows.");
    for (const point of points) {
      for (const words of [point.says]) {
        expect(summaryAge(words, point.page ? [point.page] : []) ?? 0, words).toBeLessThanOrEqual(12);
        expect(writingFaults(words).filter((fault) => fault.rule !== "reading-age"), words).toEqual([]);
      }
    }
  });

  it("leaves out adverts, counts too small to move by more than chance and the same search twice", () => {
    const words = said(gathered());
    expect(words).not.toMatch(/from 10 in|emails|\/small\/|"door handle"|brass hinges/);
  });

  it("gives a place only among the websites measured, and only when enough are", () => {
    expect(said(gathered())).not.toContain("You are number");
    const body = gathered();
    const more: SeoReportBody = { ...body, leaderboards: [...body.leaderboards, { host: "third.co.uk", isYou: false, domainRank: null, traffic: 950, top3: null, aiOverview: null }] };
    expect(said(more)).toContain("You are number 3 of 4 websites for estimated visits from Google, among yours and those you track. The next one up is third.co.uk.");
    expect(said(more)).not.toContain("AI answer links");
  });

  it("says nothing from an audit that read too little of the website", () => {
    const body = gathered();
    const thin: SeoReportBody = { ...body, pagesMoved: { ...body.pagesMoved, up: 1300, down: 1700 }, siteHealth: { ...body.siteHealth, pagesRead: 2 } };
    expect(auditSpeaks(thin)).toBe(false);
    expect(said(thin)).not.toMatch(/health score|newest audit/);
    expect(auditSpeaks({ ...thin, siteHealth: { ...thin.siteHealth, pagesRead: 900 } })).toBe(true);
    expect(said(body)).toContain("The newest audit found that 4 pages link to pages that don't work.");
  });

  it("can say every problem the audit finds, with how many pages, at a reading age of 14 or under", () => {
    const explain = englishWords("sites.audit.explain");
    for (const problem of Object.keys(CRAWL_ISSUES)) {
      const words = said(gathered(), { problems: [{ problem, pages: 37, explain: explain(problem), severity: 0 }], reasons: [] }).split("\n").find((line) => line.startsWith("The newest audit found that"))!;
      expect(words, problem).toContain("37 pages");
      expect(words, problem).not.toMatch(/these pages|main version/i);
      expect(summaryAge(words) ?? 0, words).toBeLessThanOrEqual(14);
    }
  });

  it("counts only the pages Google left out for a reason to mind", () => {
    expect(said(gathered())).toContain("Google has left 36 pages out");
    expect(said(gathered())).not.toContain("2,000");
    const gone = reportPoints(gathered(), rows({ reasons: [{ reason: "Not found (404)", pages: 71 }] }), []).find((point) => point.says.includes("71 pages"));
    // What to do about them is the eye's, never the report's (12 December 2026).
    expect(gone?.says).toBe("71 pages have gone, so Google has left them out. People who click them see an error.");
    expect(gone && "next" in gone).toBe(false);
  });

  it("sets AI assistants against the check before only when as many were asked", () => {
    const asked = (now: number, before: number) => { const body = gathered(); return said({ ...body, aiAnswers: { ...body.aiAnswers, answers: { now, before } } }); };
    expect(asked(5, 5)).toContain("named you for 8 of your 10 questions. That is up from 7");
    expect(asked(5, 4)).toContain("named you for 8 of your 10 questions.");
    expect(asked(5, 4)).not.toContain("up from 7");
  });

  it("never says searches started and stopped when they couldn't be read", () => {
    const body = gathered();
    expect(said(body)).toContain("Google started showing you for 30 searches.");
    expect(said({ ...body, keywordsMoved: { won: 0, lost: 0, steps: [], unavailable: true } })).not.toContain("started showing");
  });
});

describe("picking them", () => {
  const point = (id: string, group: ReportPoint["group"]): ReportPoint => ({ id, group, says: id });
  const all = [point("a", "pages"), point("b", "pages"), point("c", "pages"), point("d", "ai"), point("e", "conversions"), point("f", "audit")];

  it("takes Jev's highest whatever they are about, and nothing under the line", () => {
    const picked = pickPoints(all, new Map([["a", 2], ["b", 2.9], ["c", 2.5], ["d", 1.4], ["e", 3], ["f", 1.6]]));
    expect(picked.map((one) => one.id)).toEqual(["e", "b", "c", "a", "f"]);
  });

  it("keeps all of one kind when Jev scores them highest", () => {
    const many = [...Array.from({ length: 9 }, (_, at) => point(`c${at}`, "conversions")), point("x", "pages")];
    const picked = pickPoints(many, new Map(many.map((one) => [one.id, one.group === "pages" ? 2 : 2.5])));
    expect(picked).toHaveLength(MOST_POINTS);
    expect(picked.every((one) => one.group === "conversions")).toBe(true);
  });

  it("takes the first of each kind without Jev, and never more than the summary holds", () => {
    expect(pickPoints(all, new Map()).map((one) => one.id)).toEqual(["e", "a", "d", "f"]);
    expect(pickPoints(reportPoints(gathered(), rows(), []), new Map()).length).toBeLessThanOrEqual(MOST_POINTS);
  });
});
