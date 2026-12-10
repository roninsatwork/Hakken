import { describe, expect, test } from "vitest";

import type { GroupTopic } from "./topicGroupAdvice";
import { ownForTopic, ownPageIndex, type OwnPage } from "./topicOwnPages";
import { brandsNotSold, closestPages, namesNotHeld, pageByRules, planSteps, stepSentences, writtenSteps, type PagePick, type StepFound } from "./topicSteps";
import { TRIED_CHECKS } from "./topicPageChecks";
import { readingAge, writingFaults } from "./writingRules";

/** What to do for a top-level topic as finished steps: each topic's page, topics sharing one joined, and true plain sentences. */

const page = (address: string, kind: string, title: string): OwnPage => ({ page: address, kind, title, clicks: 0, seen: true });
const SHOP = ownPageIndex([
  ...Array.from({ length: 20 }, (_, at) => page(`/oak-chair-${at}.html`, "PRODUCT", `Oak Chair ${at}`)),
  page("/lighting/wall-lights.html", "CATEGORY", "Wall Lights"),
  page("/lighting/pewter-lights.html", "CATEGORY", "Pewter Range"),
  page("/other/turn-release.html", "CATEGORY", "Turn and Release"),
  page("/buy-by-brand/harbour-lamps.html", "CATEGORY", "Harbour Lamps"),
  ...Array.from({ length: 60 }, (_, at) => page(`/handles/range-${String.fromCharCode(97 + (at % 26))}${String.fromCharCode(97 + Math.floor(at / 26))}.html`, "CATEGORY", `Handles ${at}`)),
]);

const VOLUMES: Record<string, number> = { "wall lights": 900, "wall light": 900, "brass wall lights": 400, "how to fit a wall light": 90, "wall lights bigshop": 1200, "blum hinges": 700, sconce: 500 };
const volumeOf = (search: string) => VOLUMES[search] ?? 10;

function topic(name: string, missedSearches: string[], more: { missed?: number; yours?: [number, number, string | null]; theirs?: [number, number, string | null]; fit?: GroupTopic["fit"] } = {}): GroupTopic {
  const [ranked, top3, own] = more.yours ?? [0, 0, null];
  const [theirRanked, theirTop3, theirPage] = more.theirs ?? [5, 2, "/lights"];
  return {
    key: name.toLowerCase(), name, keywords: 10, searches: 1000, missing: 5, missed: more.missed ?? 1000, missedSearches, ...(more.fit ? { fit: more.fit } : {}),
    own: ownForTopic(SHOP, missedSearches.map((keyword) => ({ keyword, volume: volumeOf(keyword) }))),
    sites: [{ host: "shop.example", ranked, top3, page: own }, { host: "other.example", ranked: theirRanked, top3: theirTop3, page: theirPage }],
  };
}
const group = (key: string, topics: GroupTopic[]) => ({ key, facts: { host: "shop.example", group: key, tracked: ["other.example"], topics } });
const on = (address: string): PagePick => ({ kind: "PAGE", page: address });
const NONE = new Set<string>();

describe("a topic's page", () => {
  test("its own page is settled, and a page that only ranks for it isn't", () => {
    expect(pageByRules(topic("Wall lights", ["wall lights"]), SHOP)).toEqual(on("/lighting/wall-lights.html"));
    expect(pageByRules(topic("Black sockets", ["black sockets"], { yours: [3, 0, "/lighting/pewter-lights.html"] }), SHOP)).toEqual({ kind: "WAIT" });
    expect(pageByRules(topic("Table lamps", ["table lamps"], { yours: [3, 0, "/buy-by-brand/harbour-lamps.html"] }), SHOP)).toEqual({ kind: "WAIT" });
  });

  test("a page in another part of the website stays on the list, however big the topic's own part is", () => {
    const list = closestPages(SHOP, [{ keyword: "thumb turn lock", volume: 100 }], "handles");
    expect(list).toHaveLength(50);
    expect(list).toContain("/other/turn-release.html");
    expect(new Set(list).size).toBe(50);
  });
});

describe("steps for the top-level topics", () => {
  test("topics sharing a page are one step on the whole website, in the group whose topics miss the most", () => {
    const groups = [
      group("lighting", [topic("Wall lights", ["wall lights"], { missed: 900 }), topic("Brass wall lights", ["brass wall lights"], { missed: 400 })]),
      group("brass", [topic("Sconce", ["sconce"], { missed: 500 })]),
    ];
    const plan = planSteps(groups, () => on("/lighting/wall-lights.html"), NONE, NONE, volumeOf);
    expect(plan.get("brass")).toEqual([]);
    expect(plan.get("lighting")).toHaveLength(1);
    expect(plan.get("lighting")?.[0]?.searches.map((each) => each.search)).toEqual(["wall lights", "sconce", "brass wall lights"]);
    expect(plan.get("lighting")?.[0]?.leader).toMatchObject({ host: "other.example", ranked: 15, top3: 6 });
  });

  test("a make the shop doesn't sell gets no step, and neither does what it doesn't sell or a topic still waiting", () => {
    const blum = topic("Blum hinges", ["blum hinges"], { theirs: [5, 2, "/brands/blum"] });
    const groups = [group("hinges", [blum, topic("Reading", ["sconce"], { fit: "READS" }), topic("Waits", ["sconce"])])];
    const notSold = brandsNotSold(groups, SHOP);
    expect([...notSold]).toEqual(["blum"]);
    const plan = planSteps(groups, (each) => (each.name === "Waits" ? { kind: "WAIT" } : { kind: "NEW" }), notSold, NONE, volumeOf);
    expect(plan.get("hinges")).toEqual([]);
  });

  test("topics needing the same new page share one", () => {
    const groups = [group("software", [topic("Software development agency", ["software development agency"]), topic("Software development", ["software development"]), topic("Python", ["python developers"])])];
    const steps = planSteps(groups, () => ({ kind: "NEW" }), NONE, NONE, volumeOf).get("software") ?? [];
    expect(steps.map((step) => step.topics.length).sort()).toEqual([1, 2]);
  });

  test("another seller's name is never put in a step, and spellings sharing one figure count once", () => {
    const things = ["door lock", "wall light", "hinge", "knob", "bolt", "latch", "hook", "screw"];
    const names = namesNotHeld(things.flatMap((thing) => [thing, `${thing} bigshop`]), SHOP);
    expect([...names]).toEqual(["bigshop"]);
    const [step] = planSteps([group("lighting", [topic("Wall lights", ["wall lights bigshop", "wall lights", "wall light"])])], () => on("/lighting/wall-lights.html"), NONE, names, volumeOf).get("lighting") ?? [];
    expect(step?.searches.map((each) => each.search)).toEqual(["wall lights"]);
    expect(step?.worth).toBe(900);
  });
});

describe("a step's sentences", () => {
  const said = (topics: GroupTopic[], pick: PagePick, shop = true, found: StepFound | null = null) => {
    const [step] = planSteps([group("lighting", topics)], () => pick, NONE, NONE, volumeOf).get("lighting") ?? [];
    return step ? stepSentences(step, shop, found) : [];
  };

  test("what to do comes first, then why, with one search's own figure and no total", () => {
    expect(said([topic("Wall lights", ["wall lights", "brass wall lights", "how to fit a wall light"], { yours: [3, 1, "/lighting/wall-lights.html"] })], on("/lighting/wall-lights.html"))).toEqual([
      'Check that /lighting/wall-lights.html covers "wall lights" and "brass wall lights".',
      'Check that it answers "how to fit a wall light" too.',
      'People search "wall lights" 900 times a month, and you don\'t rank for it.',
      "You rank for 3 of the 10 keywords like these, one of them in Google's top 3.",
      "other.example ranks for 5 of the 10, with 2 in Google's top 3.",
      "Compare your page with other.example/lights.",
    ]);
  });

  test("a new page, an agency and a website that ranks for nothing are said plainly", () => {
    expect(said([topic("Sconce", ["sconce"], { theirs: [1, 1, null] })], { kind: "NEW" }, false)).toEqual([
      'Make one new page for "sconce".', "Say what you do for it.", 'People search "sconce" 500 times a month, and you don\'t rank for it.',
      "You rank for none of the 10 keywords like this.", "other.example ranks for 1 of the 10, and it's in Google's top 3.",
    ]);
  });

  const LIGHTS = on("/lighting/wall-lights.html");
  const NOTHING: StepFound = { gaps: [], unsaid: null, links: 1, onlyPage: false };
  const read = (found: Partial<StepFound>, theirs: [number, number, string | null] = [5, 2, "/lights"]) => said([topic("Wall lights", ["wall lights"], { theirs })], LIGHTS, true, { ...NOTHING, ...found });

  test("a page that has been read is only told what it lacks, beside the page that has it", () => {
    expect(read({ gaps: TRIED_CHECKS.slice(0, 1) })).toEqual([
      "On /lighting/wall-lights.html, add a few words from a client about working with you.", "See other.example/lights for an example.",
      'Your page could come up for "wall lights".', 'People search "wall lights" 900 times a month, and you don\'t rank for it.',
      "You rank for none of the 10 keywords like this.", "other.example ranks for 5 of the 10, with 2 in Google's top 3.",
    ]);
    expect(read({ unsaid: { search: "led wall lights", word: "led", inTitle: false } }).slice(0, 2)).toEqual(['If you sell "led wall lights", say so on /lighting/wall-lights.html.', 'The words on the page never say "led".']);
    expect(read({ unsaid: { search: "led wall lights company", word: "led", inTitle: true } }).slice(0, 2)).toEqual(['Say on /lighting/wall-lights.html that you sell "led wall lights".', '"led" is in the page\'s title, but not in the words on the page.']);
  });

  test("a page that lacks nothing is told about links, and never to write what it has", () => {
    expect(read({}).slice(0, 3)).toEqual(["Get more websites to link to /lighting/wall-lights.html.", "We found 1 that does.", "Ask suppliers and partners to link to it from their websites."]);
    expect(read({ links: 0 })[1]).toBe("We didn't find any that do.");
    expect(read({ links: null })[1]).toBe("Ask suppliers and partners to link to it from their websites.");
    expect(read({}, [0, 0, null]).at(-1)).toBe("No website you track has any of the 10 in Google's top 3 either.");
  });

  test("a page ahead of every tracked website is left as it is", () => {
    const ahead = topic("Wall lights", ["wall lights"], { yours: [8, 3, "/lighting/wall-lights.html"], theirs: [2, 1, "/lights"] });
    expect(said([ahead], LIGHTS, true, NOTHING)).toEqual(["Put your other pages before /lighting/wall-lights.html for now.", "You have more of its keywords in Google's top 3 than any website you track.", "You rank for 8 of its 10 keywords, 3 of them in Google's top 3."]);
    const level = topic("Wall lights", ["wall lights"], { yours: [8, 3, "/lighting/wall-lights.html"], theirs: [5, 3, "/lights"] });
    expect(said([level], LIGHTS, true, NOTHING)[0]).toBe("Get more websites to link to /lighting/wall-lights.html.");
    expect(said([level], LIGHTS, true, NOTHING).at(-1)).toBe("No website you track has more of the 10 in Google's top 3.");
    // More keywords isn't ahead: theirs has more in the top 3, so it's the one to follow.
    const wide = topic("Wall lights", ["wall lights"], { yours: [8, 1, "/lighting/wall-lights.html"], theirs: [4, 3, "/lights"] });
    expect(said([wide], LIGHTS, true, NOTHING)[0]).toBe("Get more websites to link to /lighting/wall-lights.html.");
    expect(said([wide], LIGHTS, true, NOTHING).at(-1)).toBe("other.example ranks for 4 of the 10, with 3 in Google's top 3.");
  });

  test("an article is asked for only where theirs ranks and the website has none", () => {
    expect(read({ onlyPage: true }, [5, 2, "/blog/lights"]).slice(0, 3)).toEqual(['Write an article for people who search "wall lights".', "Link it to /lighting/wall-lights.html and back.", "other.example ranks with an article, other.example/blog/lights."]);
    expect(read({ onlyPage: false }, [5, 2, "/blog/lights"])[0]).toBe("Get more websites to link to /lighting/wall-lights.html.");
    expect(read({ onlyPage: true })[0]).toBe("Get more websites to link to /lighting/wall-lights.html.");
  });

  test("every step reads at age 12 or under and breaks no writing rule", () => {
    for (const pick of [on("/lighting/wall-lights.html"), { kind: "NEW" } as const]) {
      const words = said([topic("Wall lights", ["wall lights", "brass wall lights", "sconce"])], pick).join(" ");
      expect(readingAge(words) ?? 0).toBeLessThanOrEqual(12);
      expect(writingFaults(words)).toEqual([]);
    }
    for (const found of [{}, { gaps: TRIED_CHECKS }, { unsaid: { search: "led wall lights", word: "led", inTitle: false } }]) {
      const words = read(found).join(" ");
      expect(readingAge(words) ?? 0).toBeLessThanOrEqual(12);
      expect(writingFaults(words)).toEqual([]);
    }
  });
});

describe("a top-level topic's What to do, from pages that have been read", () => {
  const stepOf = (name: string, address: string, yours: [number, number, string | null] = [0, 0, null]) => {
    const [step] = planSteps([group("lighting", [topic(name, [name.toLowerCase()], { yours })])], () => on(address), NONE, NONE, volumeOf).get("lighting") ?? [];
    if (!step) throw new Error("no step");
    return step;
  };
  const found = (more: Partial<StepFound> = {}): StepFound => ({ gaps: [], unsaid: null, links: 0, onlyPage: false, ...more });

  test("what to fix comes first, the pages that need links are one step, and a page ahead comes last", () => {
    const steps = writtenSteps([
      { step: stepOf("Wall lights", "/ahead", [9, 3, "/ahead"]), found: found() },
      { step: stepOf("Brass wall lights", "/links-a"), found: found({ links: 1 }) },
      { step: stepOf("Sconce", "/fix"), found: found({ gaps: TRIED_CHECKS.slice(0, 1) }) },
      { step: stepOf("Wall light", "/links-b"), found: found() },
    ], true);
    expect(steps.map((step) => step.title)).toEqual(["On /fix, add a few words from a client about working with you", "Get more websites to link to these 2 pages", "Put your other pages before /ahead for now"]);
    expect(steps[0]?.paragraphs[0]).toBe("See other.example/lights for an example.");
    expect(steps[1]?.paragraphs.map((each) => each.split(". ")[0])).toEqual(["Ask suppliers and partners to link to them from their websites.", "We found 1 website that links to /links-a", "We didn't find any websites that link to /links-b"]);
    expect(steps[1]?.paragraphs[1]).toContain('Your page could come up for "brass wall lights".');
  });

  test("where no links are held for the website, each page that needs them is still named", () => {
    const [joined] = writtenSteps([{ step: stepOf("Brass wall lights", "/links-a"), found: found({ links: null }) }, { step: stepOf("Wall light", "/links-b"), found: found({ links: null }) }], true);
    expect(joined?.paragraphs.slice(1).map((each) => each.split(" could")[0])).toEqual(["/links-a", "/links-b"]);
  });

  test("a step for one keyword says it once", () => {
    const step = { ...stepOf("Sconce", "/links-a"), keywords: 1, leader: { host: "other.example", ranked: 1, top3: 0, page: "/lights" } };
    expect(stepSentences(step, true, found()).slice(-2)).toEqual(['People search "sconce" 500 times a month, and you don\'t rank for it.', "other.example ranks for it, but not in Google's top 3."]);
  });

  test("one page that needs links keeps its own heading, and no sentence is lost", () => {
    const step = stepOf("Sconce", "/links-a");
    const [only] = writtenSteps([{ step, found: found() }], true);
    expect(only?.title).toBe("Get more websites to link to /links-a");
    expect([`${only?.title}.`, ...(only?.paragraphs ?? [])].join(" ")).toBe(stepSentences(step, true, found()).join(" "));
  });
});
