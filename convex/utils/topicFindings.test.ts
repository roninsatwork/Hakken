import { describe, expect, test } from "vitest";
import { readFixture } from "@/src/test/readFixture";
import { candidatesFrom, findingsFrom, sameSearch, type FindingsInput, type Question } from "./topicFindings";

/**
 * Ronins' places on Google as saved on 27 November 2026, held to the words Anthony agreed on 10 December
 * (docs/plans/active/what-to-do-standard-2026-12-10.md). The questions Jev will be asked are answered by hand here.
 */
type Saved = { hosts: string[]; pages: string[]; own: FindingsInput["own"]; headings: Record<string, string>; forwards: Record<string, string>; topics: { key: string; name: string; covers: string; keywords: [string, number, string, [number, number, number][]][] }[] };
function ronins(): FindingsInput {
  const saved = readFixture<Saved>("roninsTopicPlaces");
  return {
    hosts: saved.hosts, own: saved.own, headings: new Map(Object.entries(saved.headings)), forwards: new Map(Object.entries(saved.forwards)),
    topics: saved.topics.map((topic) => ({ ...topic, keywords: topic.keywords.map(([keyword, volume, topicKey, places]) => ({ keyword, volume, topicKey, places: places.map(([site, position, page]) => ({ site, position, page: saved.pages[page] as string })) })) })),
  };
}
/** Pages that share words and sell something else. */
const NOT_THE_SAME = /logo-design-agency\|pixel|consulting$|outsourcing$|hire-ai|crm-software|ecommerce-seo|hybrid|flutter|react-js|our-work/;
/** Articles whose readers could go on to buy what Ronins sells. */
const COULD_BUY = /how-does-shopify-work|what-is-shopify-plus|law-firm|recruitment|free-apps-make-money|make-money-with-your-app/;
const byHand = ({ asks, key }: Question): boolean => (asks === "SAME_THING" ? !NOT_THE_SAME.test(key) : asks === "COULD_BUY" && COULD_BUY.test(key));

const candidates = candidatesFrom(ronins());
const found = findingsFrom(candidates, new Map(candidates.questions.map((question) => [question.key, byHand(question)])));
const topic = (key: string) => found.topics.find((each) => each.key === key)!;

describe("Ronins, as agreed", () => {
  test("the weakest are online shops, web development, then apps, with the start on apps", () => {
    expect(found.weakest.map(({ ours, theirs, us, them }) => [ours, us.top10, theirs, them.top10])).toEqual([
      ["/ecommerce-web-development/", 0, "chilliapple.co.uk/ecommerce-web-development", 106],
      ["/web-development-company/", 1, "lightflows.co.uk/web-development-agency/", 73],
      ["/app-developers-london/", 8, "pixelfield.co.uk/app-development-agency-london/", 177],
    ]);
    expect(found.startHere).toBe("/app-developers-london/");
    expect(found.weakest[2]!.us.pageTwo).toBe(21);
  });

  test("it's strong on AI, web design, marketing and branding", () => {
    expect(found.topics.filter((each) => each.ahead).map((each) => each.name)).toEqual(["AI", "Branding", "Marketing", "Web design"]);
    expect(topic("ai").top).toMatchObject({ keyword: "ai agency", volume: 9900, yours: 1, theirs: { host: "tomandco.co.uk", position: 20 } });
    // Room to grow is a search that names the page, and no tracked website is ahead on it.
    expect(topic("ai").room).toMatchObject({ keyword: "ai consultancy", volume: 1900, page: "/ai-consultancy/", yours: 30, theirs: { host: "chilliapple.co.uk", position: 44 } });
    expect(topic("software").room).toBeNull();
    // The web apps page is Software's, so it's never Mobile apps' best search.
    expect(topic("mobile-apps").top).toBeNull();
  });

  test("only two pairs of its pages compete: the two app pages, and the two with one heading", () => {
    expect(candidates.competing.map(({ pages, because, topicKey }) => [pages, because, topicKey])).toEqual([
      [["/app-developers-london/", "/mobile-app-developers/"], "SEARCHES", "mobile-apps"],
      [["/ai-consultancy/", "/"], "HEADING", "ai"],
    ]);
    expect(found.weakest[2]!.pages).toEqual(["/app-developers-london/", "/mobile-app-developers/"]);
  });

  test("each missing page is the kind that ranks, with the search that shows it", () => {
    const missing = (key: string) => topic(key).missing.map(({ kind, backing, onlyOne }) => [kind, backing.keyword, backing.volume, backing.theirs, onlyOne]);
    expect(missing("ecommerce")).toEqual([["GUIDE", "how does shopify work", 880, 9, true], ["GUIDE", "shopify plus ecommerce platform", 50, 2, true]]);
    expect(missing("web-design")).toEqual([["EXAMPLES", "law firm web design", 720, 3, true], ["EXAMPLES", "recruitment website design", 880, 6, true]]);
    // A second guide to how apps make money is the same subject, so it's said once.
    expect(missing("mobile-apps")).toEqual([["GUIDE", "how do free apps make money", 210, 3, true]]);
    expect(missing("ai")).toEqual([]);
  });

  test("good pages are left alone", () => {
    expect(topic("web-design").leaveAlone.map((pair) => [pair.ours, pair.us.top10, pair.them.top10])).toEqual([["/web-design-london/", 16, 2], ["/wordpress-agency/", 15, 1]]);
    expect(topic("ecommerce").leaveAlone.map((pair) => [pair.ours, pair.us.ranked, pair.them.ranked])).toEqual([["/woocommerce-agency/", 5, 5]]);
  });

  test("no home page is compared, no topic has more than three steps and a merged page isn't asked for", () => {
    expect(candidates.pairs.filter((pair) => /^[^/]+\/?$/.test(pair.theirs))).toEqual([]);
    expect(Math.max(...found.topics.map((each) => each.competing.length + each.missing.length))).toBeLessThanOrEqual(3);
    // Its ecommerce design page forwards to its online shops page, so that's the page it's put beside.
    expect(candidates.pairs.find((pair) => pair.theirs === "plugandplaydesign.co.uk/ecommerce-website-design/")?.ours).toBe("/ecommerce-web-development/");
  });
});

test("nothing is used until its question is answered yes", () => {
  const none = findingsFrom(candidates, new Map());
  expect([none.weakest, none.startHere, none.topics.flatMap((each) => [...each.missing, ...each.behind, ...each.leaveAlone])]).toEqual([[], null, []]);
});

test("a search is one however it's typed, but a consultancy isn't an agency", () => {
  expect(sameSearch("web development agency uk")).toBe(sameSearch("website developers company"));
  expect(sameSearch("ai consultancy")).not.toBe(sameSearch("ai agency"));
});
