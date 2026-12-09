import { describe, expect, it } from "vitest";
import type { TopicFacts, TopicKeyword } from "./topicalAuthority";
import { addressFor, onePageMap, topQuestions } from "./topicOnePage";

const keyword = (search: string, volume: number, rest: Partial<TopicKeyword> = {}): TopicKeyword => ({ search, volume, intent: "BUYING", you: null, sites: [], sc: null, ...rest });

const FACTS: TopicFacts = {
  host: "ronins.co.uk",
  topic: "Flutter apps",
  tracked: ["lightflows.co.uk"],
  rankedOn: "2026-11-27",
  searchConsole: { from: "2026-09-05", to: "2026-12-04" },
  crawledOn: "2026-12-02",
  keywords: [
    keyword("flutter developers", 300, { sites: [{ host: "lightflows.co.uk", place: 4, page: "/flutter/" }] }),
    keyword("flutter app development", 900, { you: { place: 14, page: "/flutter-apps" }, sites: [{ host: "lightflows.co.uk", place: 2, page: "/flutter/" }] }),
    keyword("flutter vs react native", 200, { intent: "RESEARCHING", you: { place: 30, page: "/blog/flutter-vs-rn/" } }),
  ],
  pages: [],
};

describe("a topic's one page", () => {
  it("is your page that ranks for the most of its keywords, holding every keyword, the most searched first", () => {
    const map = onePageMap(FACTS);
    expect(map.main).toBe("/flutter-apps/");
    expect(map.subtopics).toHaveLength(1);
    expect(map.subtopics[0]).toMatchObject({ id: "s1", name: "Flutter apps", keywords: [1, 0, 2], page: { kind: "MAIN", path: "/flutter-apps/" } });
    expect(map.subtopics[0].why).toContain("lightflows.co.uk/flutter/ does best, at 2.");
  });

  it("is a new address made of the topic's name where no page of yours ranks", () => {
    const none = { ...FACTS, keywords: FACTS.keywords.map((row) => ({ ...row, you: null })) };
    expect(onePageMap(none)).toMatchObject({ main: "/flutter-apps/", subtopics: [{ page: { kind: "NEW", path: "/flutter-apps/" } }] });
    expect(onePageMap({ ...none, topic: "What does an app cost?" }).subtopics[0].page.kind).toBe("NEW");
    expect(addressFor("")).toBe("/topic/");
  });

  it("is the same page for the same figures, so nothing is carried on or asked", () => {
    expect(onePageMap(structuredClone(FACTS))).toEqual(onePageMap(FACTS));
  });
});

describe("Google's questions for a brief", () => {
  it("lists those shown for the most keywords first, each once however it's spelled", () => {
    const serps = [
      { keyword: "flutter developers", questions: ["Is Flutter good?", "What is Flutter?"] },
      { keyword: "flutter app development", questions: ["what is flutter? ", "How much does a Flutter app cost?"] },
      { keyword: "flutter vs react native", questions: ["Is Flutter better than React Native?"] },
    ];
    const volumes = new Map([["flutter developers", 300], ["flutter app development", 900], ["flutter vs react native", 200]]);
    expect(topQuestions(serps, volumes, 3)).toEqual(["What is Flutter?", "How much does a Flutter app cost?", "Is Flutter good?"]);
  });
});
