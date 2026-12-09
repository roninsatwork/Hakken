import { describe, expect, it } from "vitest";
import { typedNumbers } from "./insightEditor";
import { factsByKey } from "./insightFacts";
import {
  adviceFacts, briefFacts, briefPrompt, briefsFor, checkBriefs, firstPage, isBusy, mendBrief, pageKeyOf, pageRows, pagesOf, theirPage, withoutNames,
  type Advice, type TopicFacts, type TopicKeyword,
} from "./topicalAuthority";
import { adviceHeld } from "./topicalAuthorityWords";
import { onePageMap } from "./topicOnePage";

const keyword = (search: string, volume: number, rest: Partial<TopicKeyword> = {}): TopicKeyword => ({ search, volume, intent: "BUYING", you: null, sites: [], sc: null, ...rest });

const FACTS: TopicFacts = {
  host: "ronins.co.uk",
  topic: "App development",
  tracked: ["lightflows.co.uk", "chilliapple.co.uk"],
  rankedOn: "2026-11-27",
  searchConsole: { from: "2026-09-05", to: "2026-12-04" },
  crawledOn: "2026-12-02",
  keywords: [
    keyword("app development", 2400, { you: { place: 8, page: "/app-development" }, sites: [{ host: "lightflows.co.uk", place: 2, page: "/apps/" }], sc: { shown: 900, position: 7.4, page: "/app-development/" } }),
    keyword("app developers london", 1000, { sites: [{ host: "lightflows.co.uk", place: 1, page: "/apps/" }, { host: "chilliapple.co.uk", place: 3, page: "/london/" }] }),
    keyword("how much does an app cost", 500, { intent: "RESEARCHING", sites: [{ host: "chilliapple.co.uk", place: 1, page: "/blog/app-cost/" }] }),
    keyword("flutter app development", 300, { you: { place: 12, page: "/flutter/" }, sc: { shown: 200, position: 11, page: "/flutter/" } }),
  ],
  pages: [{ page: "/app-development/", words: 1200, depth: 1, linksIn: 40 }, { page: "/flutter/", words: 600, depth: 2, linksIn: 5 }],
};

// Since 9 December 2026 a topic is one page (`topicOnePage.ts`): every figure and brief below reads that one page.
const map = onePageMap(FACTS);
const rows = pageRows(map, FACTS);
const held = [...adviceFacts(map, rows, FACTS), ...briefFacts(FACTS)];

describe("what code works out from a topic's one page", () => {
  const byKey = new Map(held.map((entry) => [entry.key, entry.value]));

  it("is one page, set against the tracked website's page that ranks for the most of its keywords", () => {
    expect(rows.map((row) => [row.id, row.path, row.kind, row.keywords])).toEqual([["p1", "/app-development/", "MAIN", [0, 1, 2, 3]]]);
    expect(rows[0].theirs).toEqual({ host: "lightflows.co.uk", page: "/apps/" });
  });

  it("names the tracked page first for the most where it isn't the one that ranks for the most", () => {
    const split: TopicFacts = { ...FACTS, keywords: FACTS.keywords.map((row, at) => (at === 1 ? { ...row, sites: [{ host: "lightflows.co.uk", place: 4, page: "/apps/" }, { host: "chilliapple.co.uk", place: 1, page: "/london" }] } : row)) };
    expect(firstPage([1, 2], split)).toEqual({ host: "chilliapple.co.uk", page: "/london", first: 1 });
  });

  it("names a tracked website's page by its own address, and the website's own with one closing slash", () => {
    const noSlash: TopicFacts = { ...FACTS, keywords: FACTS.keywords.map((row) => ({ ...row, sites: row.sites.map((site) => ({ ...site, page: site.page.replace(/\/$/, "") })) })) };
    expect(theirPage([0, 1], noSlash)).toEqual({ host: "lightflows.co.uk", page: "/apps" });
    expect(pagesOf(noSlash, "chilliapple.co.uk").map((entry) => entry.page)).toEqual(["/blog/app-cost", "/london"]);
    expect(pagesOf(noSlash, "ronins.co.uk").map((entry) => entry.page)).toEqual(["/app-development/", "/flutter/"]);
  });

  it("works out every figure a brief may name", () => {
    expect(Object.fromEntries(["topic.keywords", "topic.searches", "you.ranked", "you.missing", "you.missed", "you.near", "lightflows.co.uk.ranked", "lightflows.co.uk.first", "chilliapple.co.uk.top3", "k3.searches"].map((key) => [key, byKey.get(key)]))).toEqual({
      "topic.keywords": 4,
      "topic.searches": 4200,
      "you.ranked": 2,
      "you.missing": 2,
      "you.missed": 1500,
      "you.near": 2,
      "lightflows.co.uk.ranked": 2,
      "lightflows.co.uk.first": 1,
      "chilliapple.co.uk.top3": 2,
      "k3.searches": 500,
    });
    expect(new Set(adviceHeld(map, rows, FACTS).map((entry) => entry.key))).toEqual(new Set(held.map((entry) => entry.key)));
  });

  it("counts a keyword as missing only when a tracked website ranks for it, as the screens do (8 December 2026)", () => {
    const facts = { ...FACTS, keywords: [...FACTS.keywords, keyword("app ideas", 800)] };
    const one = onePageMap(facts);
    const counted = factsByKey(adviceFacts(one, pageRows(one, facts), facts));
    expect([counted.get("you.missing")?.value, counted.get("you.missed")?.value]).toEqual([2, 1500]);
  });

  it("reads a page's address and a quoted keyword as names, never figures", () => {
    const searches = new Set(["app developers 2026"]);
    expect(typedNumbers(withoutNames("Move \"app developers 2026\" to /blog/10-tips/ and lightflows.co.uk/top-10-apps/ in the top 3.", searches))).toEqual([]);
    expect(typedNumbers(withoutNames("Write \"10 more pages\" this month.", searches))).toEqual(["10"]);
  });
});

describe("the brief for a topic's page", () => {
  const advice: Advice = { stand: [], steps: [], pages: [{ page: "p1", path: "/app-development/", target: "app development", why: "" }] };
  const wanted = briefsFor(map, rows);
  const step = (title: string) => ({ title, paragraphs: ["Your website ranks for [[p1.you]] of these. Add a section for each one. Put it near the top. Then link to it.", "Look at the page again in a month. Check where it ranks. See what moved. Change one thing at a time."] });

  it("is one brief, for the topic's page", () => {
    expect(wanted.map((want) => [want.id, want.kind, want.path])).toEqual([["p1", "MAIN", "/app-development/"]]);
  });

  it("hands the brief an outline: its page, its target, its figures, its keywords, Google's questions and the tracked page's headings", () => {
    const extras = { questions: new Map([["s1", ["How much does an app cost?", "Why do apps cost so much?"]]]), headings: new Map([[pageKeyOf("lightflows.co.uk", "/apps/"), ["Apps we build", "What drives the price"]]]) };
    const prompt = briefPrompt(map, rows, advice, FACTS, held, wanted, extras);
    expect(prompt).toContain("The topic's page: /app-development/");
    expect(prompt).toContain("Write a brief for each of these: p1.");
    expect(prompt).toContain("Brief p1: /app-development/ | the topic's page, which the website has");
    expect(prompt).toContain("  its target keyword: \"app development\". Build the page round it.");
    expect(prompt).toContain("k3 \"how much does an app cost\" | [[k3.searches]] = 500 searches a month | you not ranked | best tracked: chilliapple.co.uk/blog/app-cost/, 1st");
    expect(prompt).toContain("  Google's questions on them:\n    How much does an app cost?");
    expect(prompt).toContain("  the headings on lightflows.co.uk/apps/, to learn from and never copy:\n    Apps we build");
    expect(prompt).not.toContain("subtopic");
    expect(prompt).not.toContain("what the topic's advice says");
  });

  it("lists the page's target and its most searched keywords, never every keyword", () => {
    const many: TopicFacts = { ...FACTS, keywords: [...FACTS.keywords, ...Array.from({ length: 30 }, (_, at) => keyword(`app builder ${at}`, 10 + at))] };
    const big = onePageMap(many);
    const bigRows = pageRows(big, many);
    const planned: Advice = { ...advice, pages: [{ ...advice.pages[0], target: "app builder 0" }] };
    const prompt = briefPrompt(big, bigRows, planned, many, [...adviceFacts(big, bigRows, many), ...briefFacts(many)], briefsFor(big, bigRows));
    expect(prompt).toContain("the keywords to cover, its target and the most searched first (12 of 34):\n    k5 \"app builder 0\"");
    expect(prompt).not.toContain("\"app builder 1\"");
  });

  it("fills each figure in, and says the brief's own faults so only those are asked again", () => {
    const byKey = factsByKey(held);
    const good = checkBriefs({ briefs: [{ for: "p1", steps: [step("Make it the topic's page"), step("Build it round app development"), step("Add the missing keywords"), step("See what moved")] }] }, wanted, FACTS, byKey);
    expect(good.get("p1")?.faults).toEqual([]);
    expect(good.get("p1")?.brief?.steps[0].paragraphs[0]).toBe("Your website ranks for 2 of these. Add a section for each one. Put it near the top. Then link to it.");
    const bad = checkBriefs({ briefs: [{ for: "p1", steps: [step("Make the page"), { title: "Add 3 sections", paragraphs: ["Too short."] }] }] }, wanted, FACTS, byKey);
    expect(bad.get("p1")?.faults).toEqual(expect.arrayContaining([
      "p1 has 2 steps: write 4 to 6.",
      "p1, step 2's title types 3: name each figure by its key.",
      "p1, step 2 has 1 paragraphs: write 2 to 4.",
      "p1, step 2, paragraph 1 has 1 sentences: write 4 to 6.",
    ]));
    expect(checkBriefs({ briefs: [] }, wanted, FACTS, byKey).get("p1")).toMatchObject({ brief: null, faults: ["There is no brief for p1."] });
  });

  it("holds the page's brief to its target keyword", () => {
    const off = { title: "Build it round the London keyword", paragraphs: ["Build the page round \"app developers london\". Put it in the title. Use it in the heading. Then use it in the first lines.", "Look at the page again in a month. Check where it ranks. See what moved. Change one thing at a time."] };
    const steps = [off, step("Add the missing keywords"), step("Link the pages"), step("See what moved")];
    const faults = checkBriefs({ briefs: [{ for: "p1", steps }] }, wanted, FACTS, factsByKey(held), advice).get("p1")?.faults;
    expect(faults).toEqual([
      "p1 never names its target keyword \"app development\": build the page round it.",
      "p1 builds the page round \"app developers london\", but its target is \"app development\": build it round the target.",
    ]);
  });

  it("keeps a brief's mended line in its place, and nothing else moves", () => {
    const raw = { for: "p1", steps: [{ title: "One", paragraphs: ["a", "b"] }, { title: "Two", paragraphs: ["c", "d"] }] };
    expect(mendBrief(raw, new Map([["p1, step 2, paragraph 1", "C"], ["p2, step 1's title", "Not this one"]]))).toEqual({ for: "p1", steps: [{ title: "One", paragraphs: ["a", "b"] }, { title: "Two", paragraphs: ["C", "d"] }] });
  });
});

describe("an AI too busy to answer", () => {
  it("is waited for, never counted as an answer that broke the rules", () => {
    // The words Google's Vertex sent on 6 December 2026, when a topic's map failed as though it had broken the rules.
    expect(isBusy(new Error('{"error":{"code":429,"message":"Resource exhausted. Please try again later.","status":"RESOURCE_EXHAUSTED"}}'))).toBe(true);
    expect(isBusy({ status: 503, message: "Service unavailable" })).toBe(true);
    expect(isBusy(new Error("The answer has no steps."))).toBe(false);
    expect(isBusy({ status: 400, message: "Bad request" })).toBe(false);
  });
});
