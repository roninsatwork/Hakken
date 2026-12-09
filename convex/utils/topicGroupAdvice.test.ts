import { describe, expect, it } from "vitest";
import { factsByKey } from "./insightFacts";
import { betterLines, checkMend, mendPrompt } from "./topicalAuthorityWords";
import {
  GROUP_FORMAT, TOPICAL_FIXED, checkGroupAdvice, groupFacts, groupLeader, groupPicks, groupPrompt, groupStanding, leaderOf, mendGroupAdvice, missedSearches,
  type GroupFacts, type GroupTopic,
} from "./topicGroupAdvice";

const topic = (key: string, name: string, keywords: number, searches: number, missing: number, missed: number, sites: Array<[number, number, string | null]>): GroupTopic => ({
  key, name, keywords, searches, missing, missed,
  sites: (["ronins.co.uk", "lightflows.co.uk", "chilliapple.co.uk"] as const).map((host, at) => ({ host, ranked: sites[at]?.[0] ?? 0, top10: sites[at]?.[1] ?? 0, page: sites[at]?.[2] ?? null })),
});

const FACTS: GroupFacts = {
  host: "ronins.co.uk",
  group: "Web design",
  tracked: ["lightflows.co.uk", "chilliapple.co.uk"],
  topics: [
    topic("agency", "Web design agency", 40, 5000, 12, 2000, [[10, 4, "/web-design/"], [25, 15, "/web-design-agency/"], [5, 1, "/design/"]]),
    topic("shops", "Ecommerce websites", 20, 1500, 8, 900, [[0, 0, null], [10, 6, "/ecommerce/"], [2, 0, "/shop/"]]),
    topic("wp", "WordPress design", 15, 800, 0, 0, [[12, 10, "/wordpress/"], [3, 1, "/wp/"]]),
    topic("cost", "Website costs", 10, 600, 4, 300, [[3, 1, "/web-design/"], [2, 1, "/blog/cost/"], [1, 0, "/cost/"]]),
  ],
};

const picks = groupPicks(FACTS);
const held = groupFacts(FACTS, picks);
const byKey = factsByKey(held);
/** A paragraph of five short sentences, as the writing rules ask. */
const good = (words: string) => `${words} It helps people find you. Make it short and clear. Then check it each month. Keep it up to date.`;

describe("the topics a group's What to do is about", () => {
  it("takes those a tracked website ranks for more of, the most missed searches first, then the ones you miss most", () => {
    expect(picks.map((each) => each.name)).toEqual(["Web design agency", "Ecommerce websites", "Website costs"]);
    expect(leaderOf(FACTS.topics[0])?.host).toBe("lightflows.co.uk");
    expect(leaderOf(FACTS.topics[3])).toBeNull();
  });

  it("leaves out a topic where you miss nothing, and gives a group with nothing missed no steps", () => {
    expect(picks.some((each) => each.key === "wp")).toBe(false);
    expect(groupPicks({ ...FACTS, topics: FACTS.topics.map((each) => ({ ...each, missing: 0, missed: 0 })) })).toEqual([]);
  });

  it("takes only topics the business sells, once Jev has judged them", () => {
    const judged = { ...FACTS, topics: FACTS.topics.map((each) => ({ ...each, fit: each.key === "shops" ? ("SELLS" as const) : each.key === "cost" ? ("UNSURE" as const) : ("READS" as const) })) };
    expect(groupPicks(judged).map((each) => each.key)).toEqual(["shops"]);
    expect(groupPicks({ ...judged, topics: judged.topics.filter((each) => each.key !== "shops") })).toEqual([]);
  });

  it("leaves out a topic that misses a handful of searches, unless none misses more", () => {
    const small = topic("small", "Web design St Albans", 1, 10, 1, 10, [[0, 0, null], [1, 0, "/st-albans/"]]);
    expect(groupPicks({ ...FACTS, topics: [FACTS.topics[3], small] }).map((each) => each.key)).toEqual(["cost"]);
    expect(groupPicks({ ...FACTS, topics: [small] }).map((each) => each.key)).toEqual(["small"]);
  });

  it("lists the searches missed most: ranked for by a tracked website and not by yours, each once however it's spelled", () => {
    expect(missedSearches([
      { keyword: "web design agency", volume: 900, places: [{ site: 0 }, { site: 1 }] },
      { keyword: "web designer near me", volume: 500, places: [{ site: 2 }] },
      { keyword: "website designers near me", volume: 500, places: [{ site: 1 }] },
      { keyword: "cheap web design", volume: 700, places: [{ site: 1 }] },
      { keyword: "nobody ranks", volume: 999, places: [] },
    ])).toEqual(["cheap web design", "web designer near me"]);
  });

  it("works out the group's figures and each topic's", () => {
    expect(Object.fromEntries(["group.topics", "group.keywords", "you.missing", "you.missed", "you.ranked", "you.topics", "lightflows.co.uk.ranked", "t1.leader", "t2.you", "t3.missed"].map((key) => [key, byKey.get(key)?.value]))).toEqual({
      "group.topics": 4,
      "group.keywords": 85,
      "you.missing": 24,
      "you.missed": 3200,
      "you.ranked": 25,
      "you.topics": 3,
      "lightflows.co.uk.ranked": 40,
      "t1.leader": 25,
      "t2.you": 0,
      "t3.missed": 300,
    });
    expect(groupLeader(FACTS)).toBe("lightflows.co.uk");
  });

  it("hands the writer each topic with its one page, or says it needs one", () => {
    const prompt = groupPrompt(FACTS, picks, held);
    expect(prompt).toContain("The group of topics: Web design.");
    expect(prompt).toContain("t1 Web design agency | its page: /web-design/");
    expect(prompt).toContain("  the tracked website that ranks for the most of its keywords: lightflows.co.uk, with lightflows.co.uk/web-design-agency/");
    expect(prompt).toContain("t2 Ecommerce websites | no page of your website ranks for it, so it needs a new page");
    expect(prompt).toContain("  no tracked website ranks for more of its keywords than your website");
    // Every key the list names is one the checks hold, so the words can name it.
    expect([...prompt.matchAll(/\[\[([^\]]+)\]\]/g)].every((match) => byKey.has(match[1]))).toBe(true);
    expect(GROUP_FORMAT).toContain("Never split a topic into smaller topics or pages.");
    expect(TOPICAL_FIXED).toContain(GROUP_FORMAT);
  });
});

describe("the group's What to do, checked", () => {
  const answer = {
    stand: good("You rank for [[you.ranked]] of the group's keywords, and lightflows.co.uk ranks for [[lightflows.co.uk.ranked]]."),
    steps: [
      { topic: "t1", paragraph: good("Add to /web-design/ for the [[t1.missing]] keywords lightflows.co.uk/web-design-agency/ ranks for.") },
      { topic: "t2", paragraph: good("Make a page for \"Ecommerce websites\", as lightflows.co.uk/ecommerce/ has.") },
      { topic: "t3", paragraph: good("Your page /web-design/ ranks for [[t3.you]] of these keywords.") },
    ],
  };

  it("fills each figure in, and keeps each topic's page beside its step", () => {
    const checked = checkGroupAdvice(answer, FACTS, picks, byKey);
    expect(checked.faults).toEqual([]);
    expect(checked.advice?.stand).toMatch(/^You rank for 25 of the group's keywords, and lightflows\.co\.uk ranks for 40\./);
    expect(checked.advice?.steps.map((step) => [step.topicKey, step.topic, step.page])).toEqual([["agency", "Web design agency", "/web-design/"], ["shops", "Ecommerce websites", null], ["cost", "Website costs", "/web-design/"]]);
    expect(checked.advice?.steps[0].paragraph).toMatch(/^Add to \/web-design\/ for the 12 keywords/);
  });

  it("never counts a listed search's long words against the writer", () => {
    const long = "international organisational accessibility certification";
    const told = picks.map((each, at) => (at === 0 ? { ...each, missedSearches: [long] } : each));
    const step = { ...answer, steps: [{ topic: "t1", paragraph: good(`Answer "${long}" on /web-design/.`) }, ...answer.steps.slice(1)] };
    expect(checkGroupAdvice(step, FACTS, told, byKey).faults).toEqual([]);
  });

  it("hands over the searches missed most, and refuses a search it wasn't given", () => {
    const told = picks.map((each, at) => (at === 0 ? { ...each, missedSearches: ["web design 2026"] } : each));
    expect(groupPrompt(FACTS, told, held)).toContain('the searches your website misses most here, the most searched first: "web design 2026"');
    const step = (words: string) => ({ ...answer, steps: [{ topic: "t1", paragraph: good(words) }, ...answer.steps.slice(1)] });
    expect(checkGroupAdvice(step('Answer "web design 2026," on /web-design/.'), FACTS, told, byKey).faults).toEqual([]);
    expect(checkGroupAdvice(step('Answer "web design prices" on /web-design/.'), FACTS, told, byKey).faults).toEqual([
      'Step 1 quotes "web design prices", which isn\'t a search or topic listed: quote only those, exactly as listed.',
    ]);
    expect(groupStanding(FACTS, told)).not.toBe(groupStanding(FACTS, picks));
  });

  it("asks for it whole again when a step is missing, and says each line at fault", () => {
    const short = checkGroupAdvice({ ...answer, steps: answer.steps.slice(0, 2) }, FACTS, picks, byKey);
    expect(short.whole).toEqual(["There's no step for t3 Website costs."]);
    const typed = checkGroupAdvice({ ...answer, stand: good("You rank for 25 of them, and chilliapple.co.uk/seo/ ranks for none.") }, FACTS, picks, byKey);
    expect(typed.lines.map((line) => line.where)).toEqual(["Where you stand"]);
    expect(typed.faults).toEqual(expect.arrayContaining([
      "Where you stand types 25: name each figure by its key.",
      "Where you stand names chilliapple.co.uk/seo/, which isn't in the facts: name only pages the facts list.",
    ]));
    expect(checkGroupAdvice("no", FACTS, picks, byKey).whole).toEqual(["The answer isn't JSON."]);
  });

  it("asks again for only the lines at fault, and puts each mended line back in its place", () => {
    const bad = { ...answer, steps: answer.steps.map((step, at) => (at === 1 ? { ...step, paragraph: good("It ranks for 12 keywords.") } : step)) };
    const checked = checkGroupAdvice(bad, FACTS, picks, byKey);
    expect(checked.lines.map((line) => line.where)).toEqual(["Step 2"]);
    const { prompt, ids } = mendPrompt(checked.lines, held, byKey);
    expect(prompt).toContain("It ranks for 12 keywords.");
    expect(prompt).not.toContain("Add to /web-design/");
    const fixes = checkMend({ lines: [{ id: "L1", text: good("It ranks for [[t2.you]] keywords.") }, { id: "L9", text: "Not asked for." }] }, ids);
    expect([...fixes.keys()]).toEqual(["Step 2"]);
    const mended = checkGroupAdvice(mendGroupAdvice(checked.raw!, fixes), FACTS, picks, byKey);
    expect(betterLines(checked.lines, mended.lines, fixes).size).toBe(1);
    expect(mended.faults).toEqual([]);
    expect(mended.advice?.steps[1].paragraph).toMatch(/^It ranks for 0 keywords\./);
    expect(mended.advice?.steps[0].paragraph).toBe(checked.advice?.steps[0].paragraph);
  });
});

describe("a group's standing", () => {
  it("stays the same while nothing moved, so last month's What to do is carried on", () => {
    const again = groupStanding(structuredClone(FACTS), groupPicks(structuredClone(FACTS)));
    expect(again).toBe(groupStanding(FACTS, picks));
    const moved = { ...FACTS, topics: FACTS.topics.map((each, at) => (at === 0 ? { ...each, missing: 13 } : each)) };
    expect(groupStanding(moved, groupPicks(moved))).not.toBe(groupStanding(FACTS, picks));
  });
});
