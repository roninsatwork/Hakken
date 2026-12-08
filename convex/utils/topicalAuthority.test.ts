import { describe, expect, it } from "vitest";
import { typedNumbers } from "./insightEditor";
import { factsByKey } from "./insightFacts";
import {
  adviceFacts, articleText, briefFacts, briefPrompt, briefsFor, checkAdvice, checkBriefs, checkMap, firstPage, fitArticles, isBusy, mapPrompt, NOT_PLACED, pageRows, pagesOf, settleMap, theirPage,
  withoutNames, type Advice, type TopicArticle, type TopicFacts, type TopicKeyword,
} from "./topicalAuthority";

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

const MAP = {
  main: "/app-development/",
  subtopics: [
    { id: "s1", name: "App development", wants: "an app company", keywords: ["k1", "k2"], page: { kind: "MAIN", path: "/app-development/" }, why: "Set against lightflows.co.uk/apps/." },
    { id: "s2", name: "What an app costs", wants: "a price", keywords: ["k3"], page: { kind: "NEW", path: "/app-development/app-cost/" }, why: "chilliapple.co.uk answers it with a guide." },
    { id: "s3", name: "Flutter apps", wants: "a Flutter team", keywords: ["k4"], page: { kind: "OWN", path: "/flutter" }, why: "The website has the page." },
  ],
};

const withSubtopics = (subtopics: unknown[]) => ({ ...MAP, subtopics });

describe("what it reads from the Reading room", () => {
  it("starts at the article's title and stops where the page's tail starts", () => {
    const body = ["Accept all cookies", "Manage preferences", "We use cookies to", "# Topical Authority: What It Is", "Build the map first.", "", "", "", "Then the pages.", "## Related posts", "Another article"].join("\n");
    expect(articleText("Topical Authority: What It Is", body)).toBe("# Topical Authority: What It Is\nBuild the map first.\n\nThen the pages.");
  });

  it("reads words pasted by hand, with no headings, whole", () => {
    expect(articleText("How to build topical authority maps", "everyone talks about it\nso here is how")).toBe("everyone talks about it\nso here is how");
  });

  it("names every article cut short or left out, never hiding a limit", () => {
    const article = (title: string, size: number, chars = size): TopicArticle => ({ title, from: "Ours", text: "x".repeat(size), chars });
    const fit = fitArticles([article("A", 40, 90), article("B", 50), article("C", 30)], 100);
    expect(fit.read.map((entry) => entry.title)).toEqual(["A", "B"]);
    expect(fit.cut).toEqual(["A"]);
    expect(fit.left).toEqual(["C"]);
  });
});

describe("the topic's map", () => {
  it("takes a map that places every keyword once", () => {
    const { map, faults } = checkMap(MAP, FACTS);
    expect(faults).toEqual([]);
    expect(map?.subtopics.map((sub) => sub.page.path)).toEqual(["/app-development/", "/app-development/app-cost/", "/flutter/"]);
    expect(map?.subtopics[0].keywords).toEqual([0, 1]);
  });

  it("says each rule a map breaks", () => {
    const { faults } = checkMap(withSubtopics([
      { ...MAP.subtopics[0], keywords: ["k1", "k2", "k9"] },
      { ...MAP.subtopics[1], keywords: ["k2"], page: { kind: "NEW", path: "/Flutter Apps/" } },
      { ...MAP.subtopics[2], page: { kind: "OWN", path: "/not-ours/" } },
      { id: "s4", name: "Other", wants: "", keywords: [], page: { kind: "JOIN", joins: "s9" }, why: "" },
    ]), FACTS);
    expect(faults).toEqual(expect.arrayContaining([
      "s1 names a keyword id that isn't in the list: k9.",
      "k2 is in both s1 and s2: put it in one.",
      "s2's new address /Flutter Apps/ must be lower case words joined by hyphens between slashes.",
      "s3's page /not-ours/ isn't on the website's list: use NEW for a page it doesn't have.",
      "s4 JOINs \"s9\", which isn't a subtopic with a page of its own.",
      "s4 has no reason.",
      "These keyword ids are in no subtopic: k3.",
    ]));
  });

  it("refuses a new address the website already has, and two main pages", () => {
    const { faults } = checkMap(withSubtopics([
      MAP.subtopics[0],
      { ...MAP.subtopics[1], page: { kind: "NEW", path: "/flutter/" } },
      { ...MAP.subtopics[2], page: { kind: "MAIN", path: "/flutter/" } },
    ]), FACTS);
    expect(faults).toEqual(expect.arrayContaining([
      "s2's new address /flutter/ is a page the website already has: use OWN.",
      "Exactly one subtopic must be MAIN, and 2 are.",
    ]));
  });

  it("knows every page in the site audit: one outside the topic is the website's own, never new", () => {
    const audited: TopicFacts = { ...FACTS, otherPages: ["/app-development/app-cost/", "/blog/"] };
    expect(checkMap(MAP, audited).faults).toEqual(["s2's new address /app-development/app-cost/ is a page the website already has: use OWN."]);
    expect(checkMap(withSubtopics([MAP.subtopics[0], { ...MAP.subtopics[1], page: { kind: "OWN", path: "/app-development/app-cost" } }, MAP.subtopics[2]]), audited).faults).toEqual([]);
    expect(mapPrompt(audited)).toContain("none is new:\n/app-development/app-cost/, /blog/");
  });

  it("counts a few keywords left unplaced as left out, and gives up on more or on a broken page", () => {
    const many: TopicFacts = { ...FACTS, keywords: [...FACTS.keywords, ...Array.from({ length: 10 }, (_, at) => keyword(`app idea ${at}`, 10))] };
    const placed = withSubtopics([{ ...MAP.subtopics[0], keywords: ["k1", "k2", ...Array.from({ length: 10 }, (_, at) => `k${at + 5}`)] }, MAP.subtopics[1], { ...MAP.subtopics[2], keywords: [] }]);
    const checked = checkMap(placed, many);
    const settled = settleMap(checked.map, checked.faults.filter((fault) => fault.startsWith("These keyword ids")), many);
    expect(settled?.mended).toBe(1);
    expect(settled?.map.subtopics.at(-1)).toMatchObject({ name: "Not placed", keywords: [3], page: { kind: "LEAVE" } });
    expect(settleMap(checked.map, checked.faults, many)).toBeNull();
    const fewer = checkMap(withSubtopics([MAP.subtopics[0], MAP.subtopics[1]]), FACTS);
    expect(settleMap(fewer.map, fewer.faults, FACTS)).toBeNull();
  });
});

describe("what code works out from the map", () => {
  const map = checkMap(MAP, FACTS).map;
  if (!map) throw new Error("The map didn't check.");
  const rows = pageRows(map, FACTS);
  const held = new Map(adviceFacts(map, rows, FACTS).map((entry) => [entry.key, entry.value]));

  it("orders the pages by what's at stake and sets each against a tracked website's page", () => {
    expect(rows.map((row) => [row.id, row.path, row.priority])).toEqual([
      ["p1", "/app-development/", "MEDIUM"],
      ["p2", "/app-development/app-cost/", "MEDIUM"],
      ["p3", "/flutter/", "LOW"],
    ]);
    expect(rows[0].theirs).toEqual({ host: "lightflows.co.uk", page: "/apps/" });
    expect(rows[2].theirs).toBeNull();
  });

  it("names the tracked page first for the most where it isn't the one that ranks for the most", () => {
    const split: TopicFacts = { ...FACTS, keywords: FACTS.keywords.map((row, at) => (at === 1 ? { ...row, sites: [{ host: "lightflows.co.uk", place: 4, page: "/apps/" }, { host: "chilliapple.co.uk", place: 1, page: "/london" }] } : row)) };
    const splitRows = pageRows(map, split);
    expect(firstPage(splitRows[0].keywords, split)).toEqual({ host: "chilliapple.co.uk", page: "/london", first: 1 });
    expect(adviceFacts(map, splitRows, split).find((entry) => entry.key === "p1.leader.first")?.value).toBe(1);
    expect(held.has("p1.leader.first")).toBe(false);
  });

  it("names a tracked website's page by its own address, and the website's own with one closing slash", () => {
    const noSlash: TopicFacts = { ...FACTS, keywords: FACTS.keywords.map((row) => ({ ...row, sites: row.sites.map((site) => ({ ...site, page: site.page.replace(/\/$/, "") })) })) };
    expect(theirPage([0, 1], noSlash)).toEqual({ host: "lightflows.co.uk", page: "/apps" });
    expect(pagesOf(noSlash, "chilliapple.co.uk").map((entry) => entry.page)).toEqual(["/blog/app-cost", "/london"]);
    expect(pagesOf(noSlash, "ronins.co.uk").map((entry) => entry.page)).toEqual(["/app-development/", "/flutter/"]);
  });

  it("works out every figure the advice may name", () => {
    expect(Object.fromEntries(["topic.keywords", "topic.searches", "you.ranked", "you.missing", "you.missed", "you.near", "lightflows.co.uk.ranked", "lightflows.co.uk.first", "chilliapple.co.uk.top3"].map((key) => [key, held.get(key)]))).toEqual({
      "topic.keywords": 4,
      "topic.searches": 4200,
      "you.ranked": 2,
      "you.missing": 2,
      "you.missed": 1500,
      "you.near": 2,
      "lightflows.co.uk.ranked": 2,
      "lightflows.co.uk.first": 1,
      "chilliapple.co.uk.top3": 2,
    });
    expect(Object.fromEntries(["p1.theirs.ranked", "p1.both", "p1.above", "p1.page", "p1.missed", "p3.seen", "p3.words", "s2.missed"].map((key) => [key, held.get(key)]))).toEqual({
      "p1.theirs.ranked": 2,
      "p1.both": 1,
      "p1.above": 1,
      "p1.page": 1,
      "p1.missed": 1000,
      "p3.seen": 1,
      "p3.words": 600,
      "s2.missed": 500,
    });
  });

  it("sends back advice with a typed figure, a figure it doesn't hold or a missing page", () => {
    const answer = {
      stand: ["The website ranks for [[you.ranked]] of the keywords. It is missing 2 of them. The cost page is [[p2.nothing]]. That is all."],
      steps: [{ title: "Build the cost page", page: "p2", paragraphs: ["Short one."] }],
      pages: [{ page: "p1", target: "k3", why: "The main page." }],
    };
    const { advice, faults } = checkAdvice(answer, rows, FACTS, factsByKey(adviceFacts(map, rows, FACTS)));
    expect(advice?.stand[0]).toContain("ranks for 2 of the keywords");
    expect(faults).toEqual(expect.arrayContaining([
      "Where you stand, paragraph 1 types 2: name each figure by its key.",
      "Where you stand, paragraph 1 names figures that aren't held: p2.nothing.",
      "There are 1 steps: write 5 to 12.",
      "No step is about p3 /flutter/.",
      "p1's target must be one of its own keywords' ids.",
      "\"pages\" has nothing for p2.",
    ]));
  });

  it("counts a keyword as missing only when a tracked website ranks for it, as the screens do (8 December 2026)", () => {
    const facts = { ...FACTS, keywords: [...FACTS.keywords, keyword("app ideas", 800)] };
    const held = factsByKey(adviceFacts(map, rows, facts));
    expect([held.get("you.missing")?.value, held.get("you.missed")?.value]).toEqual([2, 1500]);
  });

  it("sends back advice that names a page the facts don't hold", () => {
    const line = "chilliapple.co.uk/london/ and lightflows.co.uk/apps/ rank well. Build /app-development/app-cost/ next. Chilliapple also has chilliapple.co.uk/manchester/ and /leeds/. Link from the home page at ronins.co.uk/.";
    const answer = { stand: [line], steps: [], pages: [] };
    const { faults } = checkAdvice(answer, rows, FACTS, factsByKey(adviceFacts(map, rows, FACTS)));
    expect(faults.filter((fault) => fault.includes("isn't in the facts"))).toEqual([
      "Where you stand, paragraph 1 names chilliapple.co.uk/manchester/, /leeds/, which isn't in the facts: name only pages the facts list.",
    ]);
  });

  it("reads a page's address and a quoted keyword as names, never figures", () => {
    const searches = new Set(["app developers 2026"]);
    expect(typedNumbers(withoutNames("Move \"app developers 2026\" to /blog/10-tips/ and lightflows.co.uk/top-10-apps/ in the top 3.", searches))).toEqual([]);
    expect(typedNumbers(withoutNames("Write \"10 more pages\" this month.", searches))).toEqual(["10"]);
  });
});

describe("each page's brief", () => {
  const checked = checkMap(withSubtopics([MAP.subtopics[0], MAP.subtopics[1], { ...MAP.subtopics[2], page: { kind: "LEAVE" }, why: "No Flutter work to show." }]), FACTS).map;
  if (!checked) throw new Error("The map didn't check.");
  const map = { ...checked, subtopics: [...checked.subtopics, { id: "s4", name: NOT_PLACED, wants: "", keywords: [], page: { kind: "LEAVE" as const }, why: "" }] };
  const rows = pageRows(map, FACTS);
  const held = [...adviceFacts(map, rows, FACTS), ...briefFacts(FACTS)];
  const advice: Advice = {
    stand: [],
    steps: [
      { title: "Make the cost page", page: "p2", paragraphs: ["Make it."] },
      { title: "Leave out Flutter for now", page: null, paragraphs: ["Leave \"flutter app development\" out."] },
      { title: "Link the pages", page: null, paragraphs: ["Link them."] },
    ],
    pages: [],
  };
  const wanted = briefsFor(map, rows);
  const step = (title: string) => ({ title, paragraphs: ["Your website ranks for [[p1.you]] of these. Add a section for each one. Put it near the top. Then link to it.", "Look at the page again in a month. Check where it ranks. See what moved. Change one thing at a time."] });

  it("gives each page of the plan a brief, then each subtopic left out, but not the keywords code placed", () => {
    expect(wanted.map((want) => [want.id, want.kind, want.path])).toEqual([["p1", "MAIN", "/app-development/"], ["p2", "NEW", "/app-development/app-cost/"], ["s3", "LEAVE", null]]);
  });

  it("hands each brief its page, its keywords, its figures and what the advice says about it", () => {
    const prompt = briefPrompt(map, rows, advice, FACTS, held, wanted.slice(1));
    expect(prompt).toContain("Write a brief for each of these: p2, s3.");
    expect(prompt).toContain("Brief p2: /app-development/app-cost/ | a new page");
    expect(prompt).toContain("    Make the cost page: Make it.");
    expect(prompt).toContain("Brief s3: a subtopic left out, with no page for now");
    expect(prompt).toContain("    Leave out Flutter for now: Leave \"flutter app development\" out.");
    expect(prompt).toContain("[[k3.searches]] = 500");
    expect(prompt).toContain("k4 | \"flutter app development\"");
    expect(prompt).not.toContain("Brief p1");
    expect(prompt).not.toContain("Link the pages: Link them.");
  });

  it("fills each figure in, and says each brief's own faults so only those are asked again", () => {
    const byKey = factsByKey(held);
    const briefs = checkBriefs({ briefs: [
      { for: "p1", steps: [step("Make it the main page"), step("Build it round the main keyword"), step("Add the missing keywords"), step("See what moved")] },
      { for: "p2", steps: [step("Make the page"), { title: "Add 3 sections", paragraphs: ["Too short."] }] },
    ] }, wanted, FACTS, byKey);
    expect(briefs.get("p1")?.faults).toEqual([]);
    expect(briefs.get("p1")?.brief?.steps[0].paragraphs[0]).toBe("Your website ranks for 1 of these. Add a section for each one. Put it near the top. Then link to it.");
    expect(briefs.get("p2")?.faults).toEqual(expect.arrayContaining([
      "p2 has 2 steps: write 4 to 6.",
      "p2, step 2's title types 3: name each figure by its key.",
      "p2, step 2 has 1 paragraphs: write 2 to 4.",
      "p2, step 2, paragraph 1 has 1 sentences: write 4 to 6.",
    ]));
    expect(briefs.get("s3")).toEqual({ brief: null, faults: ["There is no brief for s3."] });
  });

  it("holds a page's brief to the target keyword the advice gave it", () => {
    const planned: Advice = { ...advice, pages: [{ page: "p1", path: "/app-development/", target: "app development", why: "It's the main page." }] };
    expect(briefPrompt(map, rows, planned, FACTS, held, wanted.slice(0, 1))).toContain("its target keyword, from the topic's advice: \"app development\". Build the page round it. It's the main page.");
    const off = { title: "Build it round the London keyword", paragraphs: ["Build the page round \"app developers london\". Put it in the title. Use it in the heading. Then use it in the first lines.", "Look at the page again in a month. Check where it ranks. See what moved. Change one thing at a time."] };
    const steps = [off, step("Add the missing keywords"), step("Link the pages"), step("See what moved")];
    const faults = checkBriefs({ briefs: [{ for: "p1", steps }] }, wanted.slice(0, 1), FACTS, factsByKey(held), planned).get("p1")?.faults;
    expect(faults).toEqual([
      "p1 never names its target keyword \"app development\": build the page round it.",
      "p1 builds the page round \"app developers london\", but its target is \"app development\": build it round the target.",
    ]);
  });
});

describe("an AI too busy to answer", () => {
  it("is waited for, never counted as an answer that broke the rules", () => {
    // The words Google's Vertex sent on 6 December 2026, when a topic's map failed as though it had broken the rules.
    expect(isBusy(new Error('{"error":{"code":429,"message":"Resource exhausted. Please try again later.","status":"RESOURCE_EXHAUSTED"}}'))).toBe(true);
    expect(isBusy({ status: 503, message: "Service unavailable" })).toBe(true);
    expect(isBusy(new Error("The answer has no subtopics list."))).toBe(false);
    expect(isBusy({ status: 400, message: "Bad request" })).toBe(false);
  });
});
