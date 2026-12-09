import { describe, expect, it } from "vitest";
import { assembleBody, EMPTY_ANALYTICS, EMPTY_SEARCH, reportDates, reportWeeks, type SeoReportBody } from "./seoReportShape";
import { checkSummary, dayWords, periodDays, summaryDays, summaryFacts, summaryPrompt, type SummaryUpdate } from "./seoReportSummary";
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
  it("leaves out searches won and lost when New and lost couldn't be read, never states 0 of each", () => {
    const body = gathered();
    expect(keysOf(body)).toEqual(expect.arrayContaining(["keywords.won", "keywords.lost"]));
    const unknown: SeoReportBody = { ...body, keywordsMoved: { won: 0, lost: 0, steps: [], unavailable: true } };
    expect(keysOf(unknown)).not.toContain("keywords.won");
    expect(keysOf(unknown)).not.toContain("keywords.lost");
    const prompt = JSON.parse(summaryPrompt(unknown, "example.co.uk", summaryFacts(unknown), [])) as { notKnown?: string[] };
    expect(prompt.notKnown?.[0]).toContain("Searches won and lost");
    expect((JSON.parse(summaryPrompt(body, "example.co.uk", summaryFacts(body), [])) as { notKnown?: string[] }).notKnown).toBeUndefined();
  });

  it("never gives the four boxes' own figures, only which way they went", () => {
    const body = gathered();
    const values = summaryFacts(body).map((fact) => fact.value);
    for (const box of [1500, 1200, 40, 44, 420, 380]) expect(values).not.toContain(box);
    const prompt = JSON.parse(summaryPrompt(body, "example.co.uk", summaryFacts(body), [])) as { theBoxesBesideYou: Record<string, string> };
    expect(prompt.theBoxesBesideYou).toMatchObject({ visitsFromGoogleAndOtherSearchEngines: "up", conversions: "down", googleClicks: "up", namedInAiAnswers: "up" });
    // Nothing the writer is given says "organic", which it repeated on 9 December 2026.
    expect(JSON.stringify(prompt)).not.toMatch(/organic/i);
  });

  it("places the website among the websites it tracks on each leaderboard", () => {
    const facts = new Map(summaryFacts(gathered()).map((fact) => [fact.key, fact.value]));
    expect(facts.get("leaderboards.tracked")).toBe(2);
    expect(facts.get("leaderboards.domainRankPlace")).toBe(2);
    expect(facts.get("leaderboards.trafficPlace")).toBe(2);
    expect(facts.get("leaderboards.top3Place")).toBe(1);
    expect(facts.get("leaderboards.aiOverviewPlace")).toBe(2);
  });

  it("reads Volatility only inside Search Console's dates", () => {
    const facts = new Map(summaryFacts(gathered()).map((fact) => [fact.key, fact.value]));
    expect(facts.get("volatility.highest")).toBe(6.2);
    expect(facts.get("volatility.average")).toBe(4.1);
  });

  it("names Volatility in plain words, never by its name", () => {
    for (const fact of summaryFacts(gathered()).filter((one) => one.key.startsWith("volatility."))) {
      expect(fact.label).not.toMatch(/volatility/i);
      expect(fact.label).toContain("Google's results moved");
    }
  });

  it("names Search Console's figures by the days Search Console holds, not the report's", () => {
    // The report runs 4 November to 3 December; Search Console's newest day is 1 December, so its figures run 2 November
    // to 1 December against 3 October to 1 November (8 December 2026: the summary named the report's dates for them).
    const body = gathered();
    const facts = new Map(summaryFacts(body).map((fact) => [fact.key, fact]));
    expect(facts.get("tracked.clicks.now")).toMatchObject({ from: "2026-11-02", to: "2026-12-01" });
    expect(facts.get("tracked.clicks.before")).toMatchObject({ from: "2026-10-03", to: "2026-11-01" });
    expect(facts.get("tracked.clicks.change")?.label).toContain("compared with the 30 days before");
    expect(facts.get("pages.up")).toMatchObject({ from: "2026-11-02", to: "2026-12-01" });
    // Google Analytics keeps the report's own dates.
    expect(facts.get("leads.rate")).toMatchObject({ from: dates.from, to: dates.to });
    const allowed = summaryDays(body, []);
    for (const day of ["2026-11-02", "2026-12-01", "2026-10-03", "2026-11-01"]) expect(allowed.has(dayWords(day))).toBe(true);
    const prompt = JSON.parse(summaryPrompt(body, "example.co.uk", summaryFacts(body), [])) as { searchConsoleDays?: string };
    // Its 30 days end earlier, and are still "these 30 days": its own dates beside the report's read as a mistake.
    expect(prompt.searchConsoleDays).toContain("end on 1 December");
    expect(prompt.searchConsoleDays).not.toContain("2 November");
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
    // Measured against the earlier dates, never "from" them, which read as a rise during them (8 December 2026).
    expect(facts.get("tracked.clicks.change")?.label).toContain("how far it fell compared with the 30 days before");
    expect(facts.get("quickWins.change")?.label).toContain("how far it rose compared with");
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
  it("are the report's dates, Search Console's own and each core update's", () => {
    const updates: SummaryUpdate[] = [{ title: "November 2026 core update", startedOn: "2026-11-11", finishedOn: "2026-11-25", announced: false }];
    const days = summaryDays(gathered(), updates);
    expect(days).toEqual(new Set([
      "4 November", "3 December", "5 October", "3 November",
      "2 November", "1 December", "3 October", "1 November",
      "11 November", "25 November",
      // The day Google's results moved most.
      "10 November",
    ]));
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

  it("sends back a paragraph that lists more than three figures", () => {
    const listed = "You won [[keywords.won]] searches and lost [[keywords.lost]]. [[pages.up]] pages rose and [[pages.down]] fell.";
    const faults = checkSummary({ paragraphs: [...good.slice(0, 3), listed] }, facts, days).faults;
    expect(faults).toContain("Paragraph 4 names 4 figures. Keep the 3 that matter most and say what they mean for the business.");
  });

  it("sends back a tool's own name for a figure, and enquiries", () => {
    const faults = checkSummary({ paragraphs: [...good.slice(0, 2), "Google's Volatility was high in November. Watch your pages.", "This can bring more enquiries. Keep going."] }, facts, days).faults;
    expect(faults.some((fault) => fault.startsWith("Paragraph 3 says \"Volatility\"."))).toBe(true);
    expect(faults.some((fault) => fault.startsWith("Paragraph 4 says \"enquiries\". Say conversions."))).toBe(true);
  });

  it("sends back \"your 1 tracked page\", and passes \"your 6 tracked pages\"", () => {
    const body = gathered();
    body.trackedPages.pages = 1;
    const one = summaryFacts(body);
    const said = (paragraph: string, from: typeof facts) => checkSummary({ paragraphs: [...good.slice(0, 3), paragraph] }, from, days).faults;
    expect(said("Your [[tracked.pages]] tracked page got fewer clicks. Look at its title.", one).some((fault) => fault.includes("your [[tracked.pages]]"))).toBe(true);
    expect(said("Your [[tracked.pages]] tracked pages got fewer clicks. Look at their titles.", facts)).toEqual([]);
  });

  it("sends back a change said as if it happened during the earlier dates, and passes one with \"than\"", () => {
    const said = (paragraph: string) => checkSummary({ paragraphs: [...good.slice(0, 3), paragraph] }, facts, days).faults;
    // Search Console's earlier dates start on 3 October in this report.
    expect(said("That group rose by [[quickWins.change]] from 3 October to 1 November. Work on it next.").some((fault) => fault.includes("during the earlier dates"))).toBe(true);
    expect(said("That group is [[quickWins.change]] bigger than from 3 October to 1 November. Work on it next.")).toEqual([]);
  });

  it("sends back a score with no scale, and passes one that says it", () => {
    const said = (paragraph: string) => checkSummary({ paragraphs: [...good.slice(0, 3), paragraph] }, facts, days).faults;
    expect(said("Google's results moved most on 10 November, reaching [[volatility.highest]]. Check your top pages.").some((fault) => fault.includes("no scale"))).toBe(true);
    expect(said("Google's results moved most on 10 November, reaching [[volatility.highest]] out of 10. Check your top pages.")).toEqual([]);
  });

  it("sends back the newest audit's score said with dates, and passes it said at the newest audit", () => {
    const said = (paragraph: string) => checkSummary({ paragraphs: [...good.slice(0, 3), paragraph] }, facts, days).faults;
    expect(said("From 4 November to 3 December, your health score is [[health.score.now]] out of 100. Fix the worst problems.").some((fault) => fault.includes("newest check or audit"))).toBe(true);
    expect(said("Your health score is [[health.score.now]] out of 100 at the newest audit. Fix the worst problems.")).toEqual([]);
  });

  it("sends back advice that names no place to work", () => {
    const faults = checkSummary({ paragraphs: [...good.slice(0, 3), "Keep building helpful content. More people will find you."] }, facts, days).faults;
    expect(faults.some((fault) => fault.includes("Say which page or searches to work on"))).toBe(true);
  });
});

describe("where the summary's steps point", () => {
  it("gives the pages that lost and gained most clicks by name", () => {
    const body = gathered();
    body.pagesMoved.lines = [
      { page: "https://example.co.uk/services", way: "up", clicks: [] },
      { page: "https://example.co.uk/about", way: "down", clicks: [] },
      { page: "https://example.co.uk/blog", way: "down", clicks: [] },
    ];
    const prompt = JSON.parse(summaryPrompt(body, "example.co.uk", summaryFacts(body), [])) as { pagesThatLostMostClicks?: string[]; pagesThatGainedMostClicks?: string[] };
    expect(prompt.pagesThatLostMostClicks).toEqual(["https://example.co.uk/about", "https://example.co.uk/blog"]);
    expect(prompt.pagesThatGainedMostClicks).toEqual(["https://example.co.uk/services"]);
  });

  it("says the health score at the newest audit, never for the report's dates", () => {
    const facts = new Map(summaryFacts(gathered()).map((fact) => [fact.key, fact]));
    expect(facts.get("health.score.now")).toMatchObject({ value: 96, label: expect.stringContaining("at the newest audit") });
    expect(facts.get("health.score.now")?.from).toBeUndefined();
    expect(facts.get("health.score.change")).toMatchObject({ value: 1, unit: "score", label: expect.stringContaining("since the audit before") });
  });

  it("lets the summary name the day Google's results moved most", () => {
    expect(summaryDays(gathered(), []).has("10 November")).toBe(true);
  });
});

/**
 * The report's dates named once, then "these 30 days" (8 December 2026: "from 7 November to 6 December" beside "from 8
 * November to 7 December" read as a mistake), a small count said plainly, no sentence that only says something would
 * help, and the searches just below the top named.
 */
describe("dates named once, plain counts, no filler and named searches", () => {
  const body = gathered();
  const facts = summaryFacts(body);
  const days = summaryDays(body, []);
  const checks = { periodDays: periodDays(body, []), searches: ["web design london", "ai agency"] };
  const good = [
    "From 4 November to 3 December, [[pages.up]] pages got more clicks. Just [[pages.down]] got fewer.",
    "You now show for [[keywords.won]] new searches. You lost [[keywords.lost]] in these 30 days.",
    "Google's results moved most on 10 November, at [[volatility.highest]] out of 10.",
    "Work on \"web design london\" and \"ai agency\", which sit just below Google's top spots.",
  ];

  it("passes the dates in the first paragraph, an event's day anywhere and named searches", () => {
    expect(checkSummary({ paragraphs: good }, facts, days, checks).faults).toEqual([]);
  });

  it("sends back the report's dates named again after the first paragraph", () => {
    const faults = checkSummary({ paragraphs: [good[0], "From 4 November to 3 December, you lost [[keywords.lost]] searches.", ...good.slice(2)] }, facts, days, checks).faults;
    expect(faults).toContain('Paragraph 2 names the report\'s dates again. Name them once, in the first sentence, then say "these 30 days" or "the 30 days before".');
  });

  it("sends back a month left unnamed", () => {
    const faults = checkSummary({ paragraphs: [...good.slice(0, 3), "You lost [[keywords.lost]] searches last month."] }, facts, days, checks).faults;
    expect(faults).toContain('Paragraph 4 says "last month". Say "these 30 days" or "the 30 days before".');
  });

  it("sends back a sentence that only says something would help", () => {
    const faults = checkSummary({ paragraphs: [...good, "More Google clicks could help you pass the sites above you."] }, facts, days, checks).faults;
    expect(faults.some((fault) => fault.includes("only says something would help"))).toBe(true);
  });

  it("sends back the searches just below the top with none named", () => {
    const faults = checkSummary({ paragraphs: [...good.slice(0, 3), "Work on the searches just below Google's top spots."] }, facts, days, checks).faults;
    expect(faults.some((fault) => fault.includes("without saying which searches"))).toBe(true);
  });

  it("tells the writer which 30 days each fact is, never its dates, and marks a small count", () => {
    const prompt = JSON.parse(summaryPrompt(body, "example.co.uk", facts, [], ["web design london"])) as { searchesJustBelowTop: string[]; facts: Array<{ key: string; when: string; from?: string; isSmall?: boolean }> };
    expect(prompt.searchesJustBelowTop).toEqual(["web design london"]);
    const byKey = new Map(prompt.facts.map((fact) => [fact.key, fact]));
    expect(byKey.get("tracked.clicks.now")?.when).toBe("these 30 days");
    expect(byKey.get("tracked.clicks.before")?.when).toBe("the 30 days before");
    expect(byKey.get("health.problems")?.when).toBe("at the newest check");
    expect(byKey.get("volatility.highest")?.when).toBe("on the day it names");
    expect(prompt.facts.find((fact) => fact.key === "leads.rate")).toMatchObject({ when: "these 30 days" });
    // Conversions for every 100 visits, never a percentage: one visit can count more than once.
    const rate = facts.find((fact) => fact.key === "leads.rate");
    expect(rate?.unit).toBe("score");
    expect(checkSummary({ paragraphs: [...good.slice(0, 3), "You got [[leads.rate]] conversions for every 100 visits."] }, facts, days, checks).paragraphs?.[3]).toBe("You got 2.7 conversions for every 100 visits.");
    expect(prompt.facts.every((fact) => fact.from === undefined)).toBe(true);
    // 5 pages fell: not small. A count under 5 is.
    expect(byKey.get("pages.down")?.isSmall).toBeUndefined();
    const fewer = JSON.parse(summaryPrompt(body, "example.co.uk", facts.map((fact) => (fact.key === "pages.down" ? { ...fact, value: 2 } : fact)), [])) as { facts: Array<{ key: string; isSmall?: boolean }> };
    expect(fewer.facts.find((fact) => fact.key === "pages.down")?.isSmall).toBe(true);
  });

  it("names as bounds the report's days and Search Console's, never a core update's", () => {
    const bounds = periodDays(body, [{ title: "November 2026 core update", startedOn: dates.to, announced: false }] as unknown as SummaryUpdate[]);
    expect(bounds.has(dayWords(dates.from))).toBe(true);
    expect(bounds.has(dayWords("2026-12-01"))).toBe(true);
    expect(bounds.has(dayWords(dates.to))).toBe(false);
  });
});
