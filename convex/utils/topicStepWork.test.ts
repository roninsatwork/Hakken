import { describe, expect, test } from "vitest";

import type { GroupTopic } from "./topicGroupAdvice";
import { WHOLE_WEBSITE } from "./topicCounts";
import { ownForTopic, ownPageIndex, type OwnPage } from "./topicOwnPages";
import { TRIED_CHECKS } from "./topicPageChecks";
import { offerAsks, pageAsks, pageId, pagesToRead, planFrom, searchAsks, searchKey, topicsAsked, tornAsks, TOPICS_ASKED, whatToDo, type PagesRead, type StepAnswers, type StepWork, type WorkGroup } from "./topicStepWork";

/** The monthly What to do worked out from saved answers: who is asked, what is read, and what is said. */

const own = (page: string, title: string): OwnPage => ({ page, title, kind: "SERVICE", clicks: 0, seen: true });
const PAGES = [own("/boiler-repair/", "Boiler Repair"), own("/new-boilers/", "New Boilers"), own("/bathrooms/", "Bathrooms")];
const INDEX = ownPageIndex(PAGES);
const topic = (key: string, missed: number, search: string): GroupTopic => ({
  key, name: key, keywords: 2, searches: missed, missing: 1, missed, fit: "SELLS", own: ownForTopic(INDEX, [{ keyword: search, volume: missed }]),
  sites: [{ host: "plumbs.example", ranked: 0, top3: 0, page: null }, { host: "other.example", ranked: 3, top3: 2, page: "/boilers" }],
});
const group = (key: string, topics: GroupTopic[]): WorkGroup => ({ key, section: null, facts: { host: "plumbs.example", group: key, tracked: ["other.example"], topics } });
const GROUPS = [group("heating", [topic("repairs", 900, "boiler repair"), topic("fitting", 200, "boiler fitting")]), group("emergency", [topic("urgent", 500, "emergency boiler repair")])];
const SEARCHES: Record<string, string> = { repairs: "boiler repair", fitting: "boiler fitting", urgent: "emergency boiler repair" };
const work: StepWork = {
  groups: GROUPS, index: INDEX, business: { address: "plumbs.example", does: "Plumbing in Leeds" },
  keywords: GROUPS.flatMap(({ facts }) => facts.topics.map((each) => ({ keyword: SEARCHES[each.key] as string, topicKey: each.key, volume: each.missed }))),
  missed: new Map(Object.entries(SEARCHES).map(([key, search]) => [key, [search]])),
};
const sure = (choice: string) => ({ choice, sure: true, likely: [{ choice, value: 0.97 }] });
const on = (pages: Record<string, ReturnType<typeof sure>>, likely: StepAnswers["likelyOf"] = () => 0.95): StepAnswers => ({ pageOf: (key) => pages[key] ?? null, likelyOf: likely });
const ALL = on({ repairs: sure("/boiler-repair/"), fitting: sure("/new-boilers/"), urgent: sure("/boiler-repair/") });

describe("what Jev is asked", () => {
  test("each group's most missed topic comes before any group's second, and the rest past the limit are counted", () => {
    expect(topicsAsked(GROUPS).asked.map((each) => each.topic.key)).toEqual(["repairs", "urgent", "fitting"]);
    const many = group("many", Array.from({ length: TOPICS_ASKED + 5 }, (_, at) => topic(`t${at}`, 1000 - at, "boiler repair")));
    const { asked, past } = topicsAsked([many, GROUPS[1] as WorkGroup]);
    expect([asked.length, past]).toEqual([TOPICS_ASKED, 6]);
    expect(asked[1]?.topic.key).toBe("urgent");
  });

  test("every topic's page, then whether its searches belong there", () => {
    expect(pageAsks(work).map((ask) => ask.key).sort()).toEqual(["fitting", "repairs", "urgent"]);
    expect(searchAsks(work, ALL).map((ask) => ask.key)).toContain(searchKey("repairs", "/boiler-repair/", "boiler repair"));
    expect(tornAsks(work, on({ repairs: sure("/boiler-repair/"), fitting: sure("/new-boilers/"), urgent: sure("other") }))).toEqual([]);
  });

  test("a group with no step has its searches asked of the two pages Jev was torn between", () => {
    const torn = { choice: "/boiler-repair/", sure: false, likely: [{ choice: "/boiler-repair/", value: 0.55 }, { choice: "/bathrooms/", value: 0.4 }] };
    const answers = on({ repairs: sure("/new-boilers/"), fitting: sure("/new-boilers/"), urgent: torn }, (_topic, page) => (page === "/bathrooms/" ? 0.1 : 0.9));
    expect(tornAsks(work, answers).map((ask) => ask.key)).toEqual([searchKey("urgent", "/boiler-repair/", "emergency boiler repair"), searchKey("urgent", "/bathrooms/", "emergency boiler repair")]);
    expect(planFrom(work, answers).get("emergency")?.map((step) => step.page)).toEqual(["/boiler-repair/"]);
  });
});

describe("what is read and said", () => {
  const plan = planFrom(work, ALL);
  const ours = pageId("plumbs.example", "/boiler-repair/");
  const theirs = pageId("other.example", "/boilers");
  const there = Object.fromEntries(TRIED_CHECKS.map((check) => [check.key, 0.97]));
  const read = (more: Partial<PagesRead> = {}): PagesRead => ({
    host: "plumbs.example", checks: TRIED_CHECKS, textOf: () => "We do boiler repair, boiler fitting and emergency work.", offersOf: () => 0.95, linksOf: () => 4, ownPages: PAGES,
    checkedOf: (id) => (id === ours ? { ...there, "client-words": 0.02 } : there), ...more,
  });
  const said = (more?: Partial<PagesRead>) => new Map(whatToDo(work, plan, read(more)).map((each) => [each.groupKey, each]));
  const words = (each: { steps: { title: string; paragraphs: string[] }[] } | undefined) => (each?.steps ?? []).flatMap((step) => [step.title, ...step.paragraphs]).join(" ");

  test("each page is read once, however many steps and spellings name it", () => {
    expect(pagesToRead("plumbs.example", plan).map((page) => page.id).sort()).toEqual([theirs, ours, pageId("plumbs.example", "/new-boilers/")].sort());
    expect(pageId("www.other.example", "/boilers/")).toBe(theirs);
  });

  test("a group whose topics went into another's step points there", () => {
    expect(words(said().get("heating"))).toContain("On /boiler-repair/, add a few words from a client");
    expect(said().get("emergency")).toEqual({ groupKey: "emergency", steps: [], stepsIn: "heating" });
    expect(said().get(WHOLE_WEBSITE)).toEqual({ groupKey: WHOLE_WEBSITE, steps: [] });
  });

  test("nothing is said to be missing where either page has no answer", () => {
    for (const unread of [ours, theirs]) {
      expect(words(said({ checkedOf: (id) => (id === unread ? null : read().checkedOf(id)) }).get("heating"))).not.toContain("On /boiler-repair/, add a few words");
    }
  });

  test("a search whose every word is on the page isn't asked about", () => {
    expect(offerAsks("plumbs.example", plan, () => "Emergency boiler repair and boiler fitting.")).toEqual([]);
    expect(offerAsks("plumbs.example", plan, (id) => (id === ours ? "We mend heating." : null)).map((ask) => ask.id)).toContain(ours);
  });
});
