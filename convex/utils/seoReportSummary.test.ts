import { describe, expect, it } from "vitest";
import { assembleBody, EMPTY_ANALYTICS, EMPTY_SEARCH, reportDates, reportWeeks, type SeoReportBody } from "./seoReportShape";
import { checkSummary, dayWords, summaryDays, summaryFacts, summaryPrompt, type SummaryUpdate } from "./seoReportSummary";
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

const keysOf = (body: SeoReportBody) => summaryFacts(body).map((fact) => fact.key);

describe("the figures the summary may name", () => {
  it("never gives the four boxes' own figures, only which way they went", () => {
    const body = gathered();
    const values = summaryFacts(body).map((fact) => fact.value);
    for (const box of [1500, 1200, 40, 44, 420, 380]) expect(values).not.toContain(box);
    const prompt = JSON.parse(summaryPrompt(body, "example.co.uk", summaryFacts(body), [])) as { theBoxesBesideYou: Record<string, string> };
    expect(prompt.theBoxesBesideYou).toMatchObject({ organicVisits: "up", conversions: "down", googleClicks: "up", namedInAiAnswers: "up" });
  });

  it("places the website among the websites it tracks on each leaderboard", () => {
    const facts = new Map(summaryFacts(gathered()).map((fact) => [fact.key, fact.value]));
    expect(facts.get("leaderboards.tracked")).toBe(2);
    expect(facts.get("leaderboards.domainRankPlace")).toBe(2);
    expect(facts.get("leaderboards.trafficPlace")).toBe(2);
    expect(facts.get("leaderboards.top3Place")).toBe(1);
    expect(facts.get("leaderboards.aiOverviewPlace")).toBe(2);
  });

  it("reads Volatility only inside the report's dates", () => {
    const facts = new Map(summaryFacts(gathered()).map((fact) => [fact.key, fact.value]));
    expect(facts.get("volatility.highest")).toBe(6.2);
    expect(facts.get("volatility.average")).toBe(4.1);
  });

  it("leaves out a before nobody kept, and a change it can't work out", () => {
    const keys = keysOf(gathered());
    expect(keys).toContain("reading.visits.now");
    expect(keys).not.toContain("reading.visits.before");
    expect(keys).not.toContain("reading.visits.change");
    expect(keys).toContain("quickWins.change");
  });

  it("gives a change as its size, says which way it went in words, and moves a score in points", () => {
    const facts = new Map(summaryFacts(gathered()).map((fact) => [fact.key, fact]));
    // Tracked pages' clicks fell from 100 to 90: 10%, said as a fall, never "-10%".
    expect(facts.get("tracked.clicks.change")).toMatchObject({ value: 10, unit: "percent" });
    expect(facts.get("tracked.clicks.change")?.label).toContain("how far it fell from");
    expect(facts.get("quickWins.change")?.label).toContain("how far it rose from");
    // Site health from 95 to 96 is 1 point, not 1.1%.
    expect(facts.get("health.score.change")).toMatchObject({ value: 1, unit: "score" });
    expect(facts.get("health.score.change")?.label).toContain("in points");
  });

  it("says the conversion rate is the whole website's, never one channel's", () => {
    expect(summaryFacts(gathered()).find((fact) => fact.key === "leads.rate")?.label).toContain("whole website");
  });

  it("marks a count of one, so the model writes \"1 page\"", () => {
    const body = gathered();
    body.trackedPages.pages = 1;
    const prompt = JSON.parse(summaryPrompt(body, "example.co.uk", summaryFacts(body), [])) as { facts: Array<{ key: string; isOne?: boolean }> };
    expect(prompt.facts.find((fact) => fact.key === "tracked.pages")?.isOne).toBe(true);
    expect(prompt.facts.find((fact) => fact.key === "pages.up")?.isOne).toBeUndefined();
  });

  it("names the assistant that named the website most as people write it", () => {
    const fact = summaryFacts(gathered()).find((one) => one.key === "ai.mostNamed");
    expect(fact?.label).toContain("ChatGPT");
  });
});

describe("the days the summary may name", () => {
  it("are the report's dates and each core update's", () => {
    const updates: SummaryUpdate[] = [{ title: "November 2026 core update", startedOn: "2026-11-11", finishedOn: "2026-11-25", announced: false }];
    const days = summaryDays(gathered(), updates);
    expect(days).toEqual(new Set(["4 November", "3 December", "5 October", "3 November", "1 December", "11 November", "25 November"]));
    expect(dayWords("2026-11-04")).toBe("4 November");
  });
});

describe("checking the summary", () => {
  const facts = summaryFacts(gathered());
  const days = summaryDays(gathered(), []);
  const good = [
    "From 4 November to 3 December, [[pages.up]] pages got more clicks. Just [[pages.down]] got fewer.",
    "You now show for [[keywords.won]] new searches. You lost [[keywords.lost]].",
    "You are close to the top of Google for [[quickWins.now]] searches. These are the best ones to work on next.",
    "Your site audit found [[health.problems]] problems. Fix the ones on your busiest pages first.",
  ];

  it("passes plain paragraphs that name every figure by its key, and fills them in", () => {
    const result = checkSummary({ paragraphs: good }, facts, days);
    expect(result.faults).toEqual([]);
    expect(result.paragraphs?.[0]).toBe("From 4 November to 3 December, 12 pages got more clicks. Just 5 got fewer.");
  });

  it("sends back an answer with no paragraphs list", () => {
    expect(checkSummary({ text: "Hello" }, facts, days)).toEqual({ paragraphs: null, keyed: [], faults: ["The answer had no paragraphs list."], overAim: [] });
  });

  it("sends back too few paragraphs", () => {
    expect(checkSummary({ paragraphs: good.slice(0, 2) }, facts, days).faults).toContain("Write 4 to 7 paragraphs, not 2.");
  });

  it("sends back a typed number", () => {
    const faults = checkSummary({ paragraphs: [...good.slice(0, 3), "Your site audit found 23 problems. Fix them soon."] }, facts, days).faults;
    expect(faults.some((fault) => fault.includes("types 23"))).toBe(true);
  });

  it("sends back a figure it wasn't given", () => {
    const faults = checkSummary({ paragraphs: [...good.slice(0, 3), "Sales rose by [[sales.change]] this time."] }, facts, days).faults;
    expect(faults.some((fault) => fault.includes("sales.change"))).toBe(true);
  });

  it("sends back a day the report doesn't hold, and passes one it does", () => {
    const faults = checkSummary({ paragraphs: [...good.slice(0, 3), "Google changed on 9 November. Watch your pages."] }, facts, days).faults;
    expect(faults.some((fault) => fault.includes("9 November"))).toBe(true);
  });

  it("sends back hard words and long sentences", () => {
    const hard = "Consequently, the organisation's comprehensive optimisation initiatives demonstrably accelerated institutional discoverability considerably.";
    const faults = checkSummary({ paragraphs: [...good.slice(0, 3), `Clicks rose. ${hard}`] }, facts, days).faults;
    const age = faults.filter((fault) => fault.includes("reads at age") || fault.includes("Reading age"));
    // Said once, at the summary's own age of 12, naming the sentence to mend.
    expect(age).toHaveLength(1);
    expect(age[0]).toContain(`Its hardest sentence is "${hard}"`);
  });

  it("gives back the answer as written, keys and all, to be mended", () => {
    const keyed = [...good.slice(0, 3), "Your site audit found 23 problems. Fix them soon."];
    expect(checkSummary({ paragraphs: keyed }, facts, days).keyed).toEqual(keyed);
  });

  it("sends back a dash joining two ideas", () => {
    const faults = checkSummary({ paragraphs: [...good.slice(0, 3), "Clicks went up on your pages - that is good news for you."] }, facts, days).faults;
    expect(faults.some((fault) => fault.includes("dash"))).toBe(true);
  });
});
