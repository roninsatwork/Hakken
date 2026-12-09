import { describe, expect, test } from "vitest";

import { readFixture } from "@/src/test/readFixture";
import { mainWords } from "./topicWords";
import { brandWords } from "./topicMap";
import { groupByRules, mainKeyword, MOST_DOUBTS, MOST_GROUPS, NAMING_LEAST, namingKeyword, rankingPages, sortByRules, topicName, type RuleRow } from "./topicRules";

/**
 * Sorting keywords into topics and groups by rules (topical-authority-cheap-plan-2026-12-08.md, "Sort by rules and
 * Jev"), on one real build's saved places: 2,933 keywords of a web agency and seven tracked websites.
 */

type Fixture = { hosts: string[]; brandNames: string[]; rows: [number, string, string, number | null, number][] };
const fixture = readFixture<Fixture>("roninsTopicRanks");
const rows: RuleRow[] = fixture.rows.map(([site, keyword, page, position, volume]) => ({ site, keyword, page, position, volume }));
const brands = brandWords(fixture.hosts, fixture.brandNames);
const sorted = sortByRules({ rows, brandWords: brands });

/** What a sort decides, written plainly so two sorts compare. */
const decided = (sort: ReturnType<typeof sortByRules>) => ({
  topics: sort.topics.map((topic) => [topic.key, topic.name, topic.keywords.join("|")]),
  place: [...sort.place].sort(([a], [b]) => a.localeCompare(b)),
  brand: [...sort.brand].sort(),
  doubts: sort.doubts.map((doubt) => [doubt.kind, doubt.ask, doubt.keywords.join("|"), doubt.topics.join("|")]),
});

const groupsOf = (sort: ReturnType<typeof sortByRules>, from: readonly RuleRow[]) => {
  const volume = new Map<string, number>();
  for (const row of from) volume.set(row.keyword, Math.max(volume.get(row.keyword) ?? 0, row.volume));
  const topics = sort.topics
    .map((topic) => ({ key: topic.key, name: topic.name, keywords: topic.keywords.map((keyword) => ({ keyword, volume: volume.get(keyword) ?? 0 })) }))
    .filter((topic) => topic.keywords.length);
  const pages = new Map([...rankingPages(from, sort.brand)].map(([keyword, held]) => [keyword, [...held.keys()]]));
  return { topics, groups: groupByRules(topics, pages) };
};

describe("sorting a real build's keywords by rules", () => {
  test("the same figures give the same topics, in whatever order they come", () => {
    // Reversed, then every other row first: the order the saved rows are read in can't move a keyword.
    const shuffled = [...rows].reverse();
    const mixed = [...shuffled.filter((_, at) => at % 2 === 0), ...shuffled.filter((_, at) => at % 2 === 1)];
    expect(decided(sortByRules({ rows: mixed, brandWords: brands }))).toEqual(decided(sorted));
  });

  test("every keyword is placed, a brand search, or in one doubt", () => {
    const keywords = new Set(rows.map((row) => row.keyword));
    const doubts = sorted.doubts.filter((doubt) => doubt.kind !== "CHECK");
    const checks = sorted.doubts.filter((doubt) => doubt.kind === "CHECK");
    const inDoubt = doubts.flatMap((doubt) => doubt.keywords);
    expect(new Set(inDoubt).size).toBe(inDoubt.length);
    for (const keyword of inDoubt) expect(sorted.place.has(keyword)).toBe(false);
    for (const keyword of sorted.brand) expect(sorted.place.has(keyword)).toBe(false);
    expect(sorted.place.size + sorted.brand.size + inDoubt.length).toBe(keywords.size);
    // Most are placed by the rules alone, and Jev is asked about a few hundred at most.
    expect(sorted.place.size / keywords.size).toBeGreaterThan(0.8);
    expect(sorted.byPages + sorted.byWords).toBe(sorted.place.size);
    expect(doubts.length).toBeLessThanOrEqual(MOST_DOUBTS);
    // Every keyword the rules placed is checked by Jev too, once, in its topic, after every other doubt.
    expect(checks.map((doubt) => doubt.ask).sort()).toEqual([...sorted.place.keys()].sort());
    for (const check of checks) expect(check.topics).toEqual([sorted.place.get(check.ask)]);
    expect(sorted.doubts.slice(0, doubts.length)).toEqual(doubts);
  });

  test("a website's own name is a brand search, left out", () => {
    expect(sorted.brand.has("ronins")).toBe(true);
    expect(sorted.brand.has("pixelfield")).toBe(true);
    expect(sorted.brand.has("web design london")).toBe(false);
  });

  test("keywords that rank on the same pages or share their words are one topic", () => {
    const topicOf = (keyword: string) => sorted.place.get(keyword);
    expect(topicOf("app developers london")).toBeDefined();
    expect(topicOf("app developers london")).toBe(topicOf("app developer"));
    expect(topicOf("website design london")).toBe(topicOf("web design agency"));
    expect(topicOf("web design agency")).not.toBe(topicOf("app developer"));
  });

  test("a topic only one tracked website ranks for, in words the website never uses, is asked about", () => {
    const business = sorted.doubts.filter((doubt) => doubt.kind === "BUSINESS");
    expect(business.map((doubt) => doubt.ask)).toEqual(expect.arrayContaining(["british game companies", "wwf carbon footprint calculator"]));
    // Left in doubt, nothing of it is placed by the rules.
    for (const doubt of business) for (const keyword of doubt.keywords) expect(sorted.place.has(keyword)).toBe(false);
  });

  test("the topics are named from their most searched keyword, in sentence case", () => {
    const names = sorted.topics.filter((topic) => topic.keywords.length).map((topic) => topic.name);
    expect(names).toEqual(expect.arrayContaining(["Web design", "App developer", "AI agency"]));
    // iOS keeps its own small letter.
    for (const name of names.filter((each) => !each.startsWith("iOS"))) expect(name.charAt(0)).toBe(name.charAt(0).toUpperCase());
    expect(new Set(sorted.topics.map((topic) => topic.key)).size).toBe(sorted.topics.length);
  });

  test("the groups are the same each time, a dozen at most and Other, with every topic in one", () => {
    const { topics, groups } = groupsOf(sorted, rows);
    expect(groupsOf(sortByRules({ rows: [...rows].reverse(), brandWords: brands }), [...rows].reverse()).groups).toEqual(groups);
    expect(groups.filter((group) => group.name !== "Other").length).toBeLessThanOrEqual(MOST_GROUPS);
    const grouped = groups.flatMap((group) => group.topics);
    expect(new Set(grouped).size).toBe(grouped.length);
    expect([...grouped].sort()).toEqual(topics.map((topic) => topic.key).sort());
    expect(groups.map((group) => group.name)).toEqual(expect.arrayContaining(["Design", "Branding", "AI", "Ecommerce"]));
  });
});

/** Rows for made-up keywords: each ranking for one website on the pages named. */
const ranked = (list: [keyword: string, page: string, volume: number, site?: number][]): RuleRow[] =>
  list.map(([keyword, page, volume, site]) => ({ site: site ?? 0, keyword, page, position: 5, volume }));

describe("the rules on a few keywords", () => {
  test("keywords ranking on one page join, and the most searched names them", () => {
    const sort = sortByRules({
      rows: ranked([
        ["plumber leeds", "/plumbers/", 900],
        ["emergency plumber", "/plumbers/", 500],
        ["boiler repair", "/boilers/", 700],
        ["boiler service", "/boilers/", 300],
      ]),
      brandWords: [],
    });
    expect(sort.place.get("emergency plumber")).toBe(sort.place.get("plumber leeds"));
    expect(sort.place.get("boiler service")).toBe(sort.place.get("boiler repair"));
    expect(sort.place.get("boiler repair")).not.toBe(sort.place.get("plumber leeds"));
    expect(sort.topics.find((topic) => topic.key === sort.place.get("plumber leeds"))?.name).toBe("Plumber leeds");
  });

  test("a keyword with no page joins the topic whose words it shares", () => {
    const sort = sortByRules({
      rows: [
        ...ranked([["boiler repair", "/boilers/", 700], ["boiler repairs cost", "/boilers/", 300], ["roof repair", "/roofs/", 600], ["roof leak", "/roofs/", 200]]),
        { site: 0, keyword: "boiler repair company", page: "", position: null, volume: 50 },
      ],
      brandWords: [],
    });
    expect(sort.place.get("boiler repair company")).toBe(sort.place.get("boiler repair"));
    expect(sort.byWords).toBe(1);
  });

  test("a keyword whose pages pull to two topics alike is asked about, the rules' choice first", () => {
    const sort = sortByRules({
      rows: ranked([
        ["boiler repair", "/boilers/", 700],
        ["boiler fitting", "/boilers/", 400],
        ["radiator bleeding", "/radiators/", 600],
        ["radiator valves", "/radiators/", 300],
        ["heating help", "/boilers/", 80],
        ["heating help", "/radiators/", 80],
      ]),
      brandWords: [],
    });
    const doubt = sort.doubts.find((one) => one.ask === "heating help");
    expect(doubt?.kind).toBe("TOPIC");
    expect(doubt?.topics).toHaveLength(2);
    expect(sort.place.has("heating help")).toBe(false);
  });

  test("a topic keeps last month's key when it holds most of that topic's keywords", () => {
    const rowsOf = ranked([["boiler repair", "/boilers/", 700], ["boiler fitting", "/boilers/", 400], ["boiler service", "/boilers/", 300]]);
    const previous = new Map([["boiler repair", "heating"], ["boiler fitting", "heating"], ["boiler service", "other"]]);
    expect(sortByRules({ rows: rowsOf, brandWords: [], previous }).place.get("boiler repair")).toBe("heating");
    expect(sortByRules({ rows: rowsOf, brandWords: [] }).place.get("boiler repair")).toBe("boiler-repair");
  });

  test("a name drops a lone & and keeps six words", () => {
    expect(topicName("web & app design")).toBe("Web app design");
    expect(topicName("ai app development agency in london for startups")).toBe("AI app development agency in london");
  });

  test("a name writes short forms in full", () => {
    expect(topicName("website dev")).toBe("Website development");
    expect(topicName("ecom web design")).toBe("Ecommerce web design");
  });

  test("among spellings Google counts as one, the name is written in the order most of the topic writes its words", () => {
    const list = ["development websites", "website dev", "dev websites", "website development agency", "website development company", "website developers"];
    const volume = new Map(list.map((keyword, at) => [keyword, at < 3 ? 8100 : 1600]));
    const words = new Map(list.map((keyword) => [keyword, mainWords(keyword, new Set())]));
    expect(mainKeyword(list, volume, words)).toBe("website dev");
    expect(topicName(mainKeyword(list, volume, words) as string)).toBe("Website development");
  });
});

describe("the keyword a finished topic is named by", () => {
  const named = (volumes: Record<string, number>) => {
    const list = Object.keys(volumes);
    return namingKeyword(list, new Map(Object.entries(volumes)), new Map(list.map((keyword) => [keyword, mainWords(keyword, new Set())])));
  };
  const AI = { "lightwork ai": 720, "artificial intelligence developers": 480, "ai companies": 320, "ai development company": 310, "ai development services": 170, "ai software development": 70, "ai development agency": 60, "ai software services": 40 };

  test("never a name only one of its searches holds, in a topic with enough searches to tell", () => {
    expect(Object.keys(AI)).toHaveLength(NAMING_LEAST);
    expect(named(AI)).not.toBe("lightwork ai");
    // Too few to tell what's usual: the most searched names it.
    expect(named({ "lightwork ai": 720, "ai companies": 320 })).toBe("lightwork ai");
  });

  test("never a short form with a slash where another can name it", () => {
    expect(named({ "s/w development": 1600, "software development": 1300 })).toBe("software development");
    expect(named({ "s/w development": 1600 })).toBe("s/w development");
  });
});
