import { describe, expect, test } from "vitest";

import { readFixture } from "@/src/test/readFixture";
import { topicKeywordFacts } from "./topicFacts";
import { brandWords } from "./topicMap";
import { sortByRules, type RuleRow } from "./topicRules";
import { addressFor, mapByRules, mapFaults, SUBTOPICS_MOST } from "./topicSubtopics";
import type { TopicFacts } from "./topicalAuthority";

/**
 * Subtopics by rules (topical-authority-cheap-plan-2026-12-08.md, "Subtopics by the same rules"), on the biggest topics
 * the rules make from one real build's saved places.
 */

type Fixture = { hosts: string[]; brandNames: string[]; rows: [number, string, string, number | null, number][] };
const fixture = readFixture<Fixture>("roninsTopicRanks");
const rows: RuleRow[] = fixture.rows.map(([site, keyword, page, position, volume]) => ({ site, keyword, page, position, volume }));
const sorted = sortByRules({ rows, brandWords: brandWords(fixture.hosts, fixture.brandNames) });
const volume = new Map<string, number>();
for (const row of rows) volume.set(row.keyword, Math.max(volume.get(row.keyword) ?? 0, row.volume));

const factsOf = (name: string, keywords: readonly string[], from: readonly RuleRow[] = rows): TopicFacts => {
  const held = new Set(keywords);
  return {
    host: fixture.hosts[0] as string,
    topic: name,
    tracked: fixture.hosts.slice(1),
    rankedOn: "2026-11-27",
    searchConsole: { from: "2026-08-29", to: "2026-11-26" },
    crawledOn: "2026-11-27",
    keywords: topicKeywordFacts({
      keywords: keywords.map((keyword) => ({ keyword, volume: volume.get(keyword) ?? 0 })),
      hosts: fixture.hosts,
      ranks: from.filter((row) => held.has(row.keyword)),
      searchConsole: new Map(),
      intents: new Map(),
    }),
    pages: [],
  };
};

const biggest = [...sorted.topics].sort((a, b) => b.volume - a.volume).slice(0, 4);

describe("subtopics by rules", () => {
  test.each(biggest.map((topic) => [topic.name, topic.keywords] as const))("%s maps with no faults, every keyword placed once", (name, keywords) => {
    const facts = factsOf(name, keywords);
    const map = mapByRules(facts);
    expect(mapFaults(map, facts)).toEqual([]);
    expect(map.subtopics.length).toBeGreaterThan(0);
    expect(map.subtopics.length).toBeLessThanOrEqual(SUBTOPICS_MOST);
    const placed = map.subtopics.flatMap((subtopic) => subtopic.keywords);
    expect([...placed].sort((a, b) => a - b)).toEqual(facts.keywords.map((_, at) => at));
    expect(map.subtopics.filter((subtopic) => subtopic.page.kind === "MAIN")).toHaveLength(1);
    for (const subtopic of map.subtopics) {
      expect(subtopic.wants.length).toBeGreaterThan(0);
      expect(subtopic.why.length).toBeGreaterThan(0);
    }
  });

  test("the same facts give the same map, in whatever order the rows come", () => {
    const [topic] = biggest;
    const map = mapByRules(factsOf(topic!.name, topic!.keywords));
    expect(mapByRules(factsOf(topic!.name, [...topic!.keywords].reverse(), [...rows].reverse()))).toEqual(map);
  });

  test("the main page is the website's page ranking for most of the topic", () => {
    const topic = sorted.topics.find((one) => one.key === sorted.place.get("app developers london"))!;
    const map = mapByRules(factsOf(topic.name, topic.keywords));
    expect(map.main.startsWith("/")).toBe(true);
    expect(map.main).not.toBe(addressFor(topic.name));
  });

  test("a topic the website has no page for gets a new main page named from the topic", () => {
    const facts = factsOf("Boiler repair", []);
    facts.keywords = [
      { search: "boiler repair", volume: 900, intent: "UNJUDGED", you: null, sites: [{ host: "rival.example", place: 3, page: "/boilers/" }], sc: null },
      { search: "boiler repair cost", volume: 300, intent: "UNJUDGED", you: null, sites: [], sc: null },
    ];
    const map = mapByRules(facts);
    expect(map.main).toBe("/boiler-repair/");
    expect(mapFaults(map, facts)).toEqual([]);
  });
});
