import { describe, expect, it } from "vitest";
import { assembleBody, EMPTY_ANALYTICS, EMPTY_SEARCH, reportDates, reportWeeks, type SeoReportBody } from "./seoReportShape";
import { checkSummary, dayWords, fillSummary, periodDays, readerFaults, readerPrompt, readerSays, SEO_REPORT_FIXED, summaryAge, summaryDays, summaryFacts, summaryPrompt, withoutWrong, type CheckedSummary, type SummaryUpdate } from "./seoReportSummary";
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
    expect(prompt.theBoxesBesideYou).toMatchObject({
      visitsFromGoogleAndOtherSearchEngines: "up, against the 30 days before",
      conversions: "down, against the 30 days before",
      googleClicks: "up, against the 30 days before",
      // Two checks, never two spans of days.
      answersFromAiAssistantsThatNameYou: "up at the newest check, against the check before it",
    });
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

  it("names Volatility as what it is: how far the website's own places moved", () => {
    for (const fact of summaryFacts(gathered()).filter((one) => one.key.startsWith("volatility."))) {
      expect(fact.label).not.toMatch(/volatility|results moved/i);
      expect(fact.label).toContain("your places on Google moved");
    }
  });

  it("says what a Clarity error and a site audit's problem really count", () => {
    const facts = new Map(summaryFacts(gathered()).map((fact) => [fact.key, fact]));
    // Script errors alone, never clicks that did nothing or angry clicks (9 December 2026).
    expect(facts.get("reading.broke.now")).toMatchObject({ reads: "5 visits where a page broke", label: "Visits where a page had an error, in Microsoft Clarity" });
    expect(facts.get("health.problems")?.reads).toMatch(/kinds of problem$/);
  });

  it("names Search Console's figures by the days Search Console holds, not the report's", () => {
    // The report runs 4 November to 3 December; Search Console's newest day is 1 December, so its figures run 2 November
    // to 1 December against 3 October to 1 November (8 December 2026: the summary named the report's dates for them).
    const body = gathered();
    const facts = new Map(summaryFacts(body).map((fact) => [fact.key, fact]));
    expect(facts.get("tracked.clicks.now")).toMatchObject({ from: "2026-11-02", to: "2026-12-01" });
    expect(facts.get("tracked.clicks.before")).toMatchObject({ from: "2026-10-03", to: "2026-11-01" });
    expect(facts.get("pages.up")).toMatchObject({ from: "2026-11-02", to: "2026-12-01" });
    // Google Analytics keeps the report's own dates.
    expect(facts.get("leads.topChannel")).toMatchObject({ from: dates.from, to: dates.to });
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
    expect(facts.get("tracked.clicks.change")?.reads).toBe("10% fewer than the 30 days before");
    expect(facts.get("quickWins.change")?.reads).toMatch(/% more than the 30 days before$/);
    // Site health from 95 to 96 is 1 point, not 1.1%.
    expect(facts.get("health.score.change")).toMatchObject({ value: 1, unit: "score" });
    expect(facts.get("health.score.change")?.reads).toBe("1 point higher than the audit before");
  });

  it("says nothing of tracked pages when none are tracked", () => {
    const body = gathered();
    body.trackedPages.pages = 0;
    expect(keysOf(body).filter((key) => key.startsWith("tracked."))).toEqual([]);
  });

  it("says a health score that didn't move is the same, and asks no one about questions never asked", () => {
    const body = gathered();
    body.siteHealth.score = { now: 69, before: 69 };
    body.aiAnswers.questions = 0;
    const facts = new Map(summaryFacts(body).map((fact) => [fact.key, fact]));
    expect(facts.get("health.score.change")?.reads).toBe("the same as the audit before");
    expect(facts.has("health.score.before")).toBe(false);
    expect(facts.has("ai.questions")).toBe(false);
  });

  it("leaves out the conversion rate, which has nothing to be set against", () => {
    expect(keysOf(gathered())).not.toContain("leads.rate");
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
    expect(result.paragraphs?.[0]).toBe("From 4 November to 3 December, 12 pages got more clicks. Just 5 pages got fewer.");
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

  it("sends back enquiries, the one word it holds the writer to", () => {
    const faults = checkSummary({ paragraphs: [...good.slice(0, 3), "This can bring more enquiries. Keep going."] }, facts, days).faults;
    expect(faults).toEqual(["Paragraph 4 says \"enquiries\". Say conversions."]);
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
    expect(facts.get("health.score.change")).toMatchObject({ value: 1, unit: "score", label: "How far the website health score moved since the audit before" });
  });

  it("lets the summary name the day Google's results moved most", () => {
    expect(summaryDays(gathered(), []).has("10 November")).toBe(true);
  });
});

describe("the report's dates, named once", () => {
  const body = gathered();
  const facts = summaryFacts(body);
  const days = summaryDays(body, []);
  const checks = { periodDays: periodDays(body, []) };
  const good = [
    "From 4 November to 3 December, [[pages.up]] got more clicks. Just [[pages.down]] got fewer.",
    "You now show for [[keywords.won]] you didn't before. You lost [[keywords.lost]] in these 30 days.",
    "Your places on Google moved most on 10 November, at [[volatility.highest]].",
    "Work on \"web design london\" and \"ai agency\", which sit just below Google's top spots.",
  ];

  it("passes the dates in the first paragraph and an event's day anywhere", () => {
    expect(checkSummary({ paragraphs: good }, facts, days, checks).faults).toEqual([]);
  });

  it("sends back the report's dates named again after the first paragraph", () => {
    const faults = checkSummary({ paragraphs: [good[0], "From 4 November to 3 December, you lost [[keywords.lost]].", ...good.slice(2)] }, facts, days, checks).faults;
    expect(faults).toContain('Paragraph 2 names the report\'s dates again. Name them once, in the first sentence, then say "these 30 days" or "the 30 days before".');
  });

  it("tells the writer what each figure reads, what it counts and which days it is for, never its dates", () => {
    const prompt = JSON.parse(summaryPrompt(body, "example.co.uk", facts, [], ["web design london"])) as { searchesJustBelowTop: string[]; facts: Array<{ key: string; reads: string; what: string; when: string; from?: string }> };
    expect(prompt.searchesJustBelowTop).toEqual(["web design london"]);
    const byKey = new Map(prompt.facts.map((fact) => [fact.key, fact]));
    expect(byKey.get("tracked.clicks.now")?.when).toBe("these 30 days");
    expect(byKey.get("tracked.clicks.before")?.when).toBe("the 30 days before");
    expect(byKey.get("health.problems")?.when).toBe("at the newest check");
    expect(byKey.get("volatility.highest")).toMatchObject({ reads: "6.2 out of 10", when: "on the day it names" });
    expect(prompt.facts.every((fact) => fact.from === undefined && fact.reads.length > 0)).toBe(true);
  });

  it("names as bounds the report's days and Search Console's, never a core update's", () => {
    const bounds = periodDays(body, [{ title: "November 2026 core update", startedOn: dates.to, announced: false }] as unknown as SummaryUpdate[]);
    expect(bounds.has(dayWords(dates.from))).toBe(true);
    expect(bounds.has(dayWords("2026-12-01"))).toBe(true);
    expect(bounds.has(dayWords(dates.to))).toBe(false);
  });
});

/**
 * A figure carries its own words, so what it counts can't be left off or twisted (Anthony, 9 December 2026: "why are you
 * banning phraes thats not good").
 */
describe("a figure's own words", () => {
  const body = gathered();
  body.trackedPages.pages = 1;
  const facts = new Map(summaryFacts(body).map((fact) => [fact.key, fact]));
  const said = (text: string) => fillSummary(text, facts).text;

  it("stand in for its key", () => {
    expect(said("[[pages.up]] got more Google clicks.")).toBe("12 pages got more Google clicks.");
    expect(said("Your health score is [[health.score.now]], [[health.score.change]].")).toBe("Your health score is 96 out of 100, 1 point higher than the audit before.");
  });

  it("are said once when the writer adds some of them too", () => {
    expect(said("[[pages.up]] pages got more Google clicks.")).toBe("12 pages got more Google clicks.");
    expect(said("You are number [[leaderboards.trafficPlace]] for visits.")).toBe("You are number 2 for visits.");
    expect(said("It is [[health.score.now]] out of 100. Fix the rest.")).toBe("It is 96 out of 100. Fix the rest.");
    expect(said("Clicks were [[tracked.clicks.change]] than the 30 days before.")).toBe("Clicks were 10% fewer than the 30 days before.");
    expect(said("Look at [[pages.down]], pages that fell.")).toBe("Look at 5 pages, pages that fell.");
  });

  it("drop a count of one after \"your\"", () => {
    expect(said("Your [[tracked.pages]] got fewer clicks.")).toBe("Your tracked page got fewer clicks.");
    expect(said("You have [[tracked.pages]].")).toBe("You have 1 tracked page.");
  });

  it("say which keys weren't given", () => {
    expect(fillSummary("Sales rose by [[sales.change]].", facts).missing).toEqual(["sales.change"]);
  });
});

describe("the reading age, less the words the writer can't change", () => {
  const pages = ["https://example.co.uk/blog/kapferer-brand-identity-prism", "https://example.co.uk/ai-agency"];

  it("passes the plain paragraphs that were sent back on 9 December 2026", () => {
    const opening = "From 9 November to 8 December, you had fewer Google clicks and fewer conversions than the 30 days before. Visits from Google and other search engines also fell.";
    const steps = "Next, update your AI agency page and Kapferer brand identity prism page to win back clicks. Then work on pages for \"ai automation agency\" and \"ai development company\" to reach Google's top spots.";
    for (const plain of [opening, steps]) expect(summaryAge(plain, pages)).toBeLessThanOrEqual(12);
  });

  it("still counts every other hard word, and a page name only when the page was given", () => {
    expect(summaryAge("Organisational discoverability deteriorated considerably in November.", pages)).toBeGreaterThan(14);
    const named = "Update your Kapferer brand identity prism page.";
    expect(summaryAge(named, pages)!).toBeLessThan(summaryAge(named, [])!);
  });
});

describe("the second reader", () => {
  const body = gathered();
  const facts = summaryFacts(body);
  const paragraphs = [
    "From 4 November to 3 December, [[pages.up]] got more clicks. Just [[pages.down]] got fewer.",
    "You now show for [[keywords.won]] you didn't before.",
    "You had trouble on [[reading.broke.now]]. They are easy to fix. Your health score is [[health.score.now]].",
    "Your places on Google moved most on 10 November.",
    "Work on \"web design london\" next.",
  ];
  const checked = checkSummary({ paragraphs }, facts, summaryDays(body, []));
  const read = (...faults: Array<{ sentence: number; kind: string }>): CheckedSummary => ({ ...checked, read: readerFaults({ faults: faults.map((fault) => ({ ...fault, why: "It isn't so.", instead: "Say this." })) }, checked.paragraphs!)! });

  it("is shown each sentence as the client would see it, with what its figures count", () => {
    const prompt = JSON.parse(readerPrompt(summaryPrompt(body, "example.co.uk", facts, []), checked, facts)) as { whatTheWriterWasAsked: string; given: { facts: unknown[]; searchConsoleDays?: string }; sentences: Array<{ sentence: number; says: string; figures: Array<{ what: string; when: string }> }> };
    expect(prompt.sentences[3]).toMatchObject({ sentence: 4, says: "You had trouble on 5 visits where a page broke.", figures: [{ what: "Visits where a page had an error, in Microsoft Clarity", when: "these 30 days" }] });
    expect(prompt.sentences[4].figures).toEqual([]);
    expect(prompt.given.facts).toHaveLength(facts.length);
    // The report's dates, and never Search Console's own last day, which made it call them wrong.
    expect(prompt.whatTheWriterWasAsked).toContain("4 November to 3 December");
    expect(prompt.given.searchConsoleDays).toBeUndefined();
  });

  it("is held to the sentences it was shown, and says back what is wrong and what to say", () => {
    expect(readerFaults({ text: "Fine." }, checked.paragraphs!)).toBeNull();
    expect(readerFaults({ faults: [{ sentence: 40, kind: "untrue" }, { sentence: 1, kind: "dull" }, null] }, checked.paragraphs!)).toEqual([]);
    expect(readerSays(read({ sentence: 3, kind: "unclear" }).read![0])).toBe('Paragraph 2 says "You now show for 30 searches you didn\'t before.", which is unclear. It isn\'t so. It could say: "Say this."');
  });

  it("has an untrue sentence cut after the last try, with one that points back to it, and keeps the rest", () => {
    expect(withoutWrong(read({ sentence: 4, kind: "untrue" }))?.[2]).toBe("Your health score is 96 out of 100.");
    expect(withoutWrong(read({ sentence: 7, kind: "untrue" }))).toHaveLength(4);
    expect(withoutWrong(read({ sentence: 4, kind: "unclear" }))).toEqual(checked.paragraphs);
  });

  it("stops the report when the dates' sentence is untrue, or too little would be left", () => {
    expect(withoutWrong(read({ sentence: 1, kind: "untrue" }))).toBeNull();
    expect(withoutWrong(read({ sentence: 3, kind: "untrue" }, { sentence: 7, kind: "untrue" }))).toBeNull();
  });
});

it("gives the writer ten rules, not one for every bad line seen", () => {
  expect(SEO_REPORT_FIXED.split("\n")).toHaveLength(10);
});
