import { describe, expect, it } from "vitest";
import { typedNumbers } from "./insightEditor";
import { factsByKey } from "./insightFacts";
import {
  adviceFacts, briefFacts, briefPrompt, briefsFor, checkAdvice, checkBriefs, checkMap, firstPage, isBusy, mapPrompt, mendAdvice, mendBrief, NOT_PLACED, pageKeyOf, pageRows, pagesOf, settleMap,
  theirPage, withoutNames, type Advice, type TopicFacts, type TopicKeyword,
} from "./topicalAuthority";
import { adviceBrief, adviceHeld, betterLines, checkMend, mendPrompt, partGaps } from "./topicalAuthorityWords";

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

  it("hands each brief an outline: its page, what the advice says, its figures, its keywords, Google's questions and the tracked page's headings", () => {
    const extras = { questions: new Map([["s2", ["How much does an app cost?", "Why do apps cost so much?"]]]), headings: new Map([[pageKeyOf("chilliapple.co.uk", "/blog/app-cost/"), ["App cost in 2026", "What drives the price"]]]) };
    const prompt = briefPrompt(map, rows, advice, FACTS, held, wanted.slice(1), extras);
    expect(prompt).toContain("Write a brief for each of these: p2, s3.");
    expect(prompt).toContain("Brief p2: /app-development/app-cost/ | a new page");
    expect(prompt).toContain("    Make the cost page: Make it.");
    expect(prompt).toContain("Brief s3: a subtopic left out, with no page for now");
    expect(prompt).toContain("    Leave out Flutter for now: Leave \"flutter app development\" out.");
    expect(prompt).toContain("k3 \"how much does an app cost\" | [[k3.searches]] = 500 searches a month | you not ranked | best tracked: chilliapple.co.uk/blog/app-cost/, 1st");
    expect(prompt).toContain("k4 \"flutter app development\"");
    expect(prompt).toContain("  Google's questions on them:\n    How much does an app cost?");
    expect(prompt).toContain("  the headings on chilliapple.co.uk/blog/app-cost/, to learn from and never copy:\n    App cost in 2026");
    expect(prompt).not.toContain("Brief p1");
    expect(prompt).not.toContain("Link the pages: Link them.");
  });

  it("lists a page's target and its most searched keywords, never every keyword", () => {
    const many: TopicFacts = { ...FACTS, keywords: [...FACTS.keywords, ...Array.from({ length: 30 }, (_, at) => keyword(`app builder ${at}`, 10 + at))] };
    const big = { ...map, subtopics: map.subtopics.map((sub) => (sub.id === "s1" ? { ...sub, keywords: [...sub.keywords, ...Array.from({ length: 30 }, (_, at) => at + 4)] } : sub)) };
    const bigRows = pageRows(big, many);
    const planned: Advice = { ...advice, pages: [{ page: "p1", path: "/app-development/", target: "app builder 0", why: "It's the main page." }] };
    const prompt = briefPrompt(big, bigRows, planned, many, [...adviceFacts(big, bigRows, many), ...briefFacts(many)], briefsFor(big, bigRows).slice(0, 1));
    expect(prompt).toContain("the keywords to cover, its target and the most searched first (12 of 32):\n    k5 \"app builder 0\"");
    expect(prompt).not.toContain("\"app builder 1\"");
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
    expect(briefs.get("s3")).toMatchObject({ brief: null, faults: ["There is no brief for s3."] });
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

describe("What to do, the eye's way", () => {
  const map = checkMap(MAP, FACTS).map;
  if (!map) throw new Error("The map didn't check.");
  const rows = pageRows(map, FACTS);
  const parts = [
    { host: "ronins.co.uk", coverage: [1, 3], keywords: [1, 4], proof: [0, 2], fresh: [2, 2], ai: [0, 1], depth: [1, 3] },
    { host: "lightflows.co.uk", coverage: [2, 3], keywords: [2, 4], proof: [2, 2], fresh: [0, 1], ai: [1, 1] },
    { host: "chilliapple.co.uk", coverage: [3, 3], keywords: [2, 4], proof: [1, 2], fresh: [1, 1], ai: [0, 1] },
  ];

  it("ranks the parts you're furthest behind on, beside the tracked website best at each", () => {
    expect(partGaps(parts, "ronins.co.uk").map((gap) => [gap.part, gap.best?.host ?? null])).toEqual([
      ["proof", "lightflows.co.uk"], ["ai", "lightflows.co.uk"], ["coverage", "chilliapple.co.uk"], ["keywords", "chilliapple.co.uk"], ["depth", null], ["fresh", "chilliapple.co.uk"],
    ]);
  });

  it("hands the writer a short list of keyed facts: where it stands, the parts behind and each page", () => {
    const brief = adviceBrief(map, rows, FACTS, parts);
    expect(brief.text).toContain("[[you.missing]] = 2:");
    expect(brief.text).toContain("lightflows.co.uk, the tracked website that ranks for the most of them, its strongest page lightflows.co.uk/apps/:");
    expect(brief.text).toContain("Proof, lightflows.co.uk best:\n  [[part.proof.you]] = 0:");
    expect(brief.text).toContain("p2 /app-development/app-cost/ | a new page | medium priority");
    expect(brief.text).toContain("  keywords it could be built round: k3 \"how much does an app cost\" [[k3.searches]] = 500");
    // Every key the list names is one the checks hold, so the advice can name it.
    const held = new Set(adviceHeld(map, rows, FACTS, parts).map((entry) => entry.key));
    for (const entry of brief.facts) expect(held.has(entry.key), entry.key).toBe(true);
    expect([...brief.text.matchAll(/\[\[([^\]]+)\]\]/g)].every((match) => held.has(match[1]))).toBe(true);
  });

  const good = (words: string) => `${words} It helps people find you. Make it short and clear. Then check it each month. Keep it up to date.`;
  const answer = {
    stand: [good("Your website ranks for [[you.ranked]] of the topic's keywords.")],
    steps: [
      { title: "Build the cost page", page: "p2", paragraphs: [good("Build /app-development/app-cost/ for [[p2.keywords]] keywords."), good("Set it against chilliapple.co.uk/blog/app-cost/.")] },
      { title: "Grow the Flutter page", page: "p3", paragraphs: [good("Your page /flutter/ has [[p3.words]] words."), "It ranks for 12 keywords and is hard to read because of its exceptionally complicated vocabulary. Fix it. Now. Please."] },
      { title: "Link the pages", page: null, paragraphs: [good("Link each page to the main page."), good("Link the main page to each one.")] },
      { title: "Leave nothing out", page: null, paragraphs: [good("Every keyword has a page."), good("Keep them all.")] },
      { title: "See it working", page: null, paragraphs: [good("Look at Visibility each month."), good("Look at Search Console too.")] },
    ],
    pages: [{ page: "p1", target: "k1", why: "The main page." }, { page: "p2", target: "k3", why: "The cost page." }, { page: "p3", target: "k4", why: "The Flutter page." }],
  };

  it("asks again for only the lines at fault, with their faults and the figures they may name", () => {
    const held = factsByKey(adviceHeld(map, rows, FACTS, parts));
    const checked = checkAdvice(answer, rows, FACTS, held);
    expect(checked.whole).toEqual([]);
    expect(checked.lines.map((line) => line.where)).toEqual(["Step 2, paragraph 2"]);
    const { prompt, ids } = mendPrompt(checked.lines, adviceBrief(map, rows, FACTS, parts).facts, held);
    expect(prompt).toContain("L1 (a paragraph, Step 2, paragraph 2): It ranks for 12 keywords");
    expect(prompt).toContain("types 12: name each figure by its key.");
    expect(prompt).not.toContain("Build /app-development/app-cost/");
    expect(prompt.length).toBeLessThan(4000);
    const fixes = checkMend({ lines: [{ id: "L1", text: good("It ranks for [[p3.page]] keywords.") }, { id: "L9", text: "Not asked for." }] }, ids);
    expect([...fixes.keys()]).toEqual(["Step 2, paragraph 2"]);
    const mended = checkAdvice(mendAdvice(checked.raw!, fixes), rows, FACTS, held);
    expect(betterLines(checked.lines, mended.lines, fixes).size).toBe(1);
    expect(mended.faults).toEqual([]);
    expect(mended.advice?.steps[1].paragraphs[1]).toMatch(/^It ranks for 1 keywords\./);
    expect(mended.advice?.steps[0].paragraphs[0]).toMatch(/^Build \/app-development\/app-cost\/ for 1 keywords\./);
  });

  it("keeps a brief's mended line in its place, and nothing else moves", () => {
    const raw = { for: "p2", steps: [{ title: "One", paragraphs: ["a", "b"] }, { title: "Two", paragraphs: ["c", "d"] }] };
    expect(mendBrief(raw, new Map([["p2, step 2, paragraph 1", "C"], ["p1, step 1's title", "Not this one"]]))).toEqual({ for: "p2", steps: [{ title: "One", paragraphs: ["a", "b"] }, { title: "Two", paragraphs: ["C", "d"] }] });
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
