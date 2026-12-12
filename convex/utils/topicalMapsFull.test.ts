import { describe, expect, test } from "vitest";
import { checkBriefs, writtenFor, type BriefPage } from "./topicalMapsBrief";
import {
  BARE_NAME, JEV_NO, bareAddress, bareNames, brandOf, checkGrouping, cleanIdeas, groupPrompt, coverOf, coverParts, linksFor, nextMonth, ownWords, planOf, searchesToCheck, seedsFor, statusOf, unsharedSearches, type LinkPage,
} from "./topicalMapsFull";

/** The full map's rules with no database: seeds, cleaning, the specialist's grouping, statuses, links, the plan and the cover. */

const WHY = "People search for this by name. It helps them find you.";

describe("seeds", () => {
  test("a key topic's name, the parts of what it covers, then Search Console's searches that name it", () => {
    expect(coverParts("iPhone and Android apps")).toEqual(["iphone apps", "android apps"]);
    expect(coverParts("Web design, web development, WordPress and Webflow")).toEqual(["web design", "web development", "wordpress", "webflow"]);
    const seeds = seedsFor({ name: "Mobile apps", covers: "iPhone and Android apps" }, [
      { search: "ronins mobile apps", impressions: 900 },
      { search: "mobile app development company", impressions: 300 },
      { search: "mobile app developers near me in surrey uk today", impressions: 200 },
      { search: "web design", impressions: 5_000 },
    ], brandOf("www.ronins.co.uk"));
    expect(seeds).toEqual(["mobile apps", "iphone apps", "android apps", "mobile app development company"]);
  });

  // Anthony, 11 December 2026: "yes use jev on topical maps", and "Topics Compared uses competitors, topical maps does not".
  // Anthony, 11 December 2026, "Use both": the first measure's own words for the detail, then Jev's sort.
  test("the key topic's own words and Search Console's first, then Jev's sort, one from each small topic in turn, the biggest first", () => {
    const sorted = [
      { search: "app developers uk", volume: 700, small: "developers" },
      { search: "app creation companies uk", volume: 720, small: "developers" },
      { search: "app dev cost", volume: 400, small: "costs" },
      { search: "how much does it cost to build an app in the uk today", volume: 900, small: "costs" },
      { search: "designing an app for android", volume: 70, small: "android" },
      { search: "ronins app", volume: 50, small: "android" },
    ];
    expect(seedsFor({ name: "Mobile apps", covers: "iPhone and Android apps" }, [{ search: "mobile app development company", impressions: 300 }], "ronins", sorted)).toEqual([
      "mobile apps", "iphone apps", "android apps", "mobile app development company", "app creation companies uk", "app dev cost", "designing an app for android", "app developers uk",
    ]);
  });

  test("never more than 15 from its own words, and 30 in all", () => {
    const many = Array.from({ length: 40 }, (_, at) => ({ search: `mobile app ${at}`, impressions: 40 - at }));
    const sorted = Array.from({ length: 40 }, (_, at) => ({ search: `app search ${at}`, volume: 100 + at, small: `small ${at % 20}` }));
    expect(seedsFor({ name: "Mobile apps", covers: "" }, many, "ronins")).toHaveLength(15);
    const both = seedsFor({ name: "Mobile apps", covers: "" }, many, "ronins", sorted);
    expect(both).toHaveLength(30);
    expect(both.slice(0, 15).every((seed) => seed.startsWith("mobile app"))).toBe(true);
    // One from each of the 20 small topics before a second from any: the 15 left go to the biggest.
    expect(new Set(both.slice(15).map((seed) => Number(seed.split(" ").pop()) % 20)).size).toBe(15);
  });
});

describe("cleaning a key topic's ideas", () => {
  const clean = (ideas: Parameters<typeof cleanIdeas>[0], taken = new Map<string, string>(), most = 300) => cleanIdeas(ideas, { seeds: ["mobile apps"], floor: 10, brand: "ronins", taken, most });

  test("every search left out keeps its reason, and the seeds stay with no figure", () => {
    const { pool, leftOut } = clean([
      { search: "mobile apps", volume: 5_400, intent: "navigational" },
      { search: "mobile app developers", volume: 900 },
      { search: "Mobile  App Developers", volume: 700 },
      { search: "mobile-app developer", volume: 900 },
      { search: "ronins app", volume: 50 },
      { search: "facebook app", volume: 9_000, intent: "navigational" },
      { search: "tiny app search", volume: 5 },
      { search: "no figure app", volume: null },
      { search: "web design apps", volume: 40 },
    ], new Map([["web design apps", "Web design"]]));
    // A seed stays, though Visibility calls it a search for one company's website.
    expect(pool).toEqual([{ search: "mobile apps", volume: 5_400 }, { search: "mobile app developers", volume: 900 }]);
    const why = new Map(leftOut.map((row) => [row.search, row.why]));
    expect(why.get("mobile-app developer")).toBe('It\'s "mobile app developers" written another way, with the same Google figure.');
    expect(why.get("ronins app")).toBe("It searches for this business by name.");
    expect(why.get("facebook app")).toBe("It looks for one company's own website.");
    expect(why.get("tiny app search")).toBe("Fewer than 10 people search for it a month.");
    expect(why.get("no figure app")).toBe("Google holds no figure for it.");
    expect(why.get("web design apps")).toBe("It's on the map for Web design.");
    expect(leftOut).toHaveLength(6);
  });

  // Mobile apps' first measure (11 December 2026): "android auto apps", "apps android auto" and "auto android apps" each
  // held 8,100, and "how to hide apps on iphone" and "how do you hide apps on iphone" each 8,100.
  test("one search in any word order, or with small words added, and one Google figure is one search", () => {
    const { pool, leftOut } = clean([
      { search: "android auto apps", volume: 8_100 },
      { search: "apps android auto", volume: 8_100 },
      { search: "how to hide apps on iphone", volume: 8_100 },
      { search: "how do you hide apps on iphone", volume: 8_100 },
      { search: "hide iphone apps", volume: 4_400 },
      { search: "iphone apps hide", volume: 4_400 },
    ]);
    // "hide iphone apps" has the words of "how to hide apps on iphone", but its own figure: a search of its own, with its own copies.
    expect(pool.map((row) => row.search)).toEqual(["android auto apps", "how to hide apps on iphone", "hide iphone apps", "mobile apps"]);
    expect(leftOut.find((row) => row.search === "iphone apps hide")?.why).toBe('It\'s "hide iphone apps" written another way, with the same Google figure.');
    const why = new Map(leftOut.map((row) => [row.search, row.why]));
    expect(why.get("apps android auto")).toBe('It\'s "android auto apps" written another way, with the same Google figure.');
    expect(why.get("how do you hide apps on iphone")).toBe('It\'s "how to hide apps on iphone" written another way, with the same Google figure.');
  });

  // The stopped map of 12 December 2026, Branding's ideas: "logo design d" and "design logo s" held "logo design"'s 14,800,
  // and "graphic design agencies london" "graphic design agency london"'s 320.
  test("a letter typed alone and a plural ending in ies change nothing, with one Google figure", () => {
    const { pool, leftOut } = clean([
      { search: "logo design", volume: 14_800 },
      { search: "logo design d", volume: 14_800 },
      { search: "design logo s", volume: 14_800 },
      { search: "graphic design agencies london", volume: 320 },
      { search: "graphic design agency london", volume: 320 },
      { search: "h&m brand audit", volume: 10 },
      { search: "brand audit", volume: 10 },
    ]);
    const why = new Map(leftOut.map((row) => [row.search, row.why]));
    expect(why.get("logo design d")).toBe('It\'s "logo design" written another way, with the same Google figure.');
    expect(why.get("design logo s")).toBe('It\'s "logo design" written another way, with the same Google figure.');
    expect(why.get("graphic design agencies london")).toBe('It\'s "graphic design agency london" written another way, with the same Google figure.');
    // "h&m" is about H&M, not two letters on their own.
    expect(pool.map((row) => row.search)).toEqual(expect.arrayContaining(["h&m brand audit", "brand audit"]));
  });

  // The stopped map of 12 December 2026: "gimi ai" at 1,000,000 and "rayban branding" were in the specialist's 500.
  test("a search Jev says no to is left out, but never a seed or a search the website is found for", () => {
    const opts = { seeds: ["ai"], floor: 10, brand: "ronins", taken: new Map<string, string>(), most: 300, first: ["ai agency london"] };
    const ideas = [
      { search: "ai", volume: 300_000 },
      { search: "gimi ai", volume: 1_000_000, seed: "ai" },
      { search: "ai agency london", volume: 90 },
      { search: "ai automation agency", volume: 590, seed: "ai" },
      { search: "tiny ai search", volume: 5, seed: "ai" },
    ];
    // Jev is asked only about what the code keeps that isn't a seed or found for already.
    expect(searchesToCheck(ideas, opts)).toEqual(["gimi ai", "ai automation agency"]);
    const { pool, leftOut } = cleanIdeas(ideas, { ...opts, unfit: new Set(["gimi ai", "ai", "ai agency london"]) });
    expect(pool.map((row) => row.search)).toEqual(["ai", "ai automation agency", "ai agency london"]);
    expect(leftOut.find((row) => row.search === "gimi ai")).toEqual({ search: "gimi ai", volume: 1_000_000, why: JEV_NO });
  });

  test("the key topic's own words are asked of Jev too, and a no leaves one off while the searches found from it stay", () => {
    const topic = { name: "Ecommerce", covers: "Online shops, Shopify and WooCommerce" };
    expect(ownWords(topic, "ronins")).toEqual(["ecommerce", "online shops", "shopify", "woocommerce"]);
    const opts = { seeds: ["shopify", "shopify agency london"], floor: 10, brand: "ronins", taken: new Map<string, string>(), most: 300, first: ["shopify agency london"], own: ownWords(topic, "ronins") };
    const ideas = [
      { search: "shopify", volume: 201_000 },
      { search: "shopify agency london", volume: 140 },
      { search: "shopify development agency", volume: 390, seed: "shopify" },
    ];
    // "shopify agency london" is a seed the website is found for, so it stays whatever Jev says.
    expect(searchesToCheck(ideas, opts)).toEqual(["shopify", "shopify development agency"]);
    const { pool, leftOut } = cleanIdeas(ideas, { ...opts, unfit: new Set(["shopify", "shopify agency london"]) });
    expect(pool.map((row) => row.search)).toEqual(["shopify development agency", "shopify agency london"]);
    expect(leftOut).toEqual([{ search: "shopify", volume: 201_000, why: JEV_NO }]);
  });

  test("a single name in what a key topic covers starts its searches but isn't one, and searches about it stay", () => {
    expect(bareNames({ name: "Ecommerce", covers: "Online shops, Shopify and WooCommerce" })).toEqual(["shopify", "woocommerce"]);
    expect(bareNames({ name: "Mobile apps", covers: "iPhone and Android apps" })).toEqual([]);
    const opts = { seeds: ["shopify"], floor: 10, brand: "ronins", taken: new Map<string, string>(), most: 300, bare: ["shopify"] };
    const ideas = [
      { search: "shopify", volume: 201_000 },
      { search: "what is shopify", volume: 4_400, seed: "shopify" },
      { search: "shopify or woocommerce", volume: 720, seed: "shopify" },
    ];
    expect(searchesToCheck(ideas, opts)).toEqual(["what is shopify", "shopify or woocommerce"]);
    const { pool, leftOut } = cleanIdeas(ideas, opts);
    expect(pool.map((row) => row.search)).toEqual(["what is shopify", "shopify or woocommerce"]);
    expect(leftOut).toEqual([{ search: "shopify", volume: 201_000, why: BARE_NAME }]);
  });

  test("a seed or a search the website is found for keeps its own wording", () => {
    const { pool, leftOut } = cleanIdeas([
      { search: "agency graphic design", volume: 880 },
      { search: "graphic design agencies", volume: 880 },
      { search: "london design agency", volume: 90 },
      { search: "design agency london", volume: 90 },
    ], { seeds: ["graphic design agencies"], floor: 10, brand: "ronins", taken: new Map(), most: 300, first: ["design agency london"] });
    expect(pool.map((row) => row.search)).toEqual(["graphic design agencies", "design agency london"]);
    expect(leftOut.map((row) => row.search)).toEqual(["agency graphic design", "london design agency"]);
  });

  // The same measure: the key topic's name gave phone users' searches far more searched than every agency search, and the
  // most searched overall left 10 agency searches of 300 for the specialist.
  test("the specialist gets a fair share from each seed in turn, each seed's most searched first", () => {
    const seeds = ["mobile apps", "mobile app development company"];
    const ideas = [
      ...["hide apps", "delete apps", "update apps", "close apps"].map((search, at) => ({ search: `how to ${search} on iphone`, volume: 8_000 - at * 1_000, seed: "mobile apps" })),
      ...["uk", "london", "for startups"].map((where, at) => ({ search: `mobile app development company ${where}`, volume: 590 - at * 100, seed: "mobile app development company" })),
    ];
    const { pool, leftOut } = cleanIdeas(ideas, { seeds, floor: 10, brand: "ronins", taken: new Map(), most: 6 });
    expect(pool.map((row) => row.search)).toEqual([
      "how to hide apps on iphone", "how to delete apps on iphone", "mobile app development company uk", "mobile app development company london", "mobile apps", "mobile app development company",
    ]);
    expect(leftOut.map((row) => [row.search, row.why])).toEqual([
      ["how to update apps on iphone", "This key topic's 6 were filled, a share from each search it started from."],
      ["how to close apps on iphone", "This key topic's 6 were filled, a share from each search it started from."],
      ["mobile app development company for startups", "This key topic's 6 were filled, a share from each search it started from."],
    ]);
  });
  test("the searches the website is found for, sorted by Jev, go in first, and the rest is a fair share from each seed", () => {
    const ideas = [
      { search: "app creation companies uk", volume: 720, intent: "navigational", seed: "app dev cost" },
      { search: "app creation companies uk", volume: 720 },
      { search: "app dev cost", volume: 400 },
      { search: "mobile apps", volume: 5_400, seed: "mobile apps" },
      { search: "how to hide apps on iphone", volume: 8_100, seed: "mobile apps" },
      { search: "app cost calculator", volume: 300, seed: "app dev cost" },
    ];
    const opts = { seeds: ["mobile apps", "app dev cost"], floor: 10, brand: "ronins", taken: new Map<string, string>(), first: ["app dev cost", "app creation companies uk"] };
    const { pool, leftOut } = cleanIdeas(ideas, { ...opts, most: 3 });
    expect(pool).toEqual([{ search: "mobile apps", volume: 5_400 }, { search: "app creation companies uk", volume: 720 }, { search: "app dev cost", volume: 400 }]);
    expect(leftOut.map((row) => [row.search, row.why])).toEqual([
      ["how to hide apps on iphone", "This key topic's 3 were filled, a share from each search it started from."],
      ["app cost calculator", "This key topic's 3 were filled, a share from each search it started from."],
    ]);
    expect(cleanIdeas(ideas, { ...opts, most: 1 }).leftOut.find((row) => row.search === "app dev cost")?.why).toBe("This key topic's 1 were filled by searches the website is found for.");
  });
});

// Anthony, 6 December 2026: "you cannot just make up cities without having offices there".
describe("pages for places", () => {
  const ask = { business: "ronins.co.uk", host: "ronins.co.uk", topic: { name: "Mobile apps", covers: "iPhone and Android apps" }, ownPages: [], pool: [{ search: "mobile app developers london", volume: 480 }] };

  test("the specialist is told the business's offices, and makes a page for a place only where it has one", () => {
    const prompt = groupPrompt({ ...ask, offices: ["Hudson House, 8 Tavistock St, London WC2E 7PP", "Parallel House, 32 London Rd, Guildford GU1 2AB"] });
    expect(prompt).toContain("The business's offices, from its Google profiles:\nHudson House, 8 Tavistock St, London WC2E 7PP\nParallel House, 32 London Rd, Guildford GU1 2AB");
    expect(prompt).toContain("Make a page for a town, city or area only where the business has an office");
  });

  test("with no office known, the map has no page for a place", () => {
    expect(groupPrompt({ ...ask, offices: [] })).toContain("The business's offices aren't known, so make no page for a town, city or area.");
  });
});

describe("the specialist's grouping", () => {
  const POOL = [
    { search: "mobile app developers", volume: 900 },
    { search: "iphone app development", volume: 400 },
    { search: "iphone app developers", volume: 200 },
    { search: "how much does an app cost", volume: 300 },
    { search: "app cost calculator", volume: 50 },
  ];
  const page = (name: string, kind: string, group: string | null, searches: string[], feeds: string | null = null) => ({ name, kind, group, feeds, searches, why: WHY });
  const GOOD = {
    groups: ["Platforms", "Costs"],
    pages: [
      page("Mobile apps", "SELLS", null, ["mobile app developers"]),
      page("iPhone app development", "SELLS", "Platforms", ["iphone app development", "iphone app developers"]),
      page("How much does an app cost", "GUIDE", "Costs", ["how much does an app cost"], "Mobile apps"),
      page("A shop app we built", "CASE_STUDY", "Platforms", [], "iPhone app development"),
    ],
    leftOut: [{ search: "app cost calculator", why: "It wants a tool, not a page." }],
  };

  test("reads pages, their groups and sides, and where each guide sends readers, with every search accounted for", () => {
    const { pages, leftOut, faults, unplaced } = checkGrouping(GOOD, POOL, "Mobile apps");
    expect(faults).toEqual([]);
    expect(unplaced).toEqual([]);
    expect(pages.map((row) => [row.key, row.group, row.side, row.feeds, row.depth, row.mainSearch])).toEqual([
      ["mobile-apps", null, "SELLS", null, 1, "mobile app developers"],
      ["iphone-app-development", "Platforms", "SELLS", null, 2, "iphone app development"],
      ["how-much-does-an-app-cost", "Costs", "AROUND", "mobile-apps", 2, "how much does an app cost"],
      ["a-shop-app-we-built", "Platforms", "AROUND", "iphone-app-development", 3, null],
    ]);
    expect(leftOut).toEqual([{ search: "app cost calculator", volume: 50, why: "It wants a tool, not a page." }]);
  });

  test("a search on two pages, one not given, one never placed and a page in no group are faults", () => {
    const { faults, unplaced } = checkGrouping({
      groups: ["Platforms", "Costs"],
      pages: [
        page("Mobile apps", "SELLS", null, ["mobile app developers", "made up search"]),
        page("iPhone apps", "SELLS", "Nowhere", ["mobile app developers", "iphone app development"]),
        page("A case study", "CASE_STUDY", "Platforms", [], "Not a page"),
      ],
      leftOut: [],
    }, POOL, "Mobile apps");
    const said = faults.join("\n");
    expect(said).toMatch(/isn't one of the searches given/);
    expect(said).toMatch(/on more than one page/);
    expect(said).toMatch(/isn't one of the groups/);
    expect(said).toMatch(/isn't a page that sells/);
    expect(unplaced).toEqual(["iphone app developers", "how much does an app cost", "app cost calculator"]);
  });

  test("a map with one group, no case study and no pages are faults", () => {
    const { faults } = checkGrouping({ groups: ["Only"], pages: [page("Mobile apps", "SELLS", null, ["mobile app developers"])] }, POOL, "Mobile apps");
    expect(faults.join("\n")).toMatch(/needs 2 to 8 groups/);
    expect(faults.join("\n")).toMatch(/no case study/);
    expect(checkGrouping({ pages: [] }, POOL, "AI").faults).toEqual(["The answer held no pages."]);
  });
});

describe("held to Google's results", () => {
  test("a search sharing none of Google's top 10 with the rest of its page is found", () => {
    const results = new Map([
      ["iphone app development", new Set(["a.com/iphone", "b.com/apps"])],
      ["iphone app developers", new Set(["b.com/apps", "c.com"])],
      ["android tablets", new Set(["d.com"])],
    ]);
    expect(unsharedSearches([{ name: "iPhone apps", searches: ["iphone app development", "iphone app developers", "android tablets", "not held"] }], results))
      .toEqual([{ name: "iPhone apps", searches: ["android tablets"] }]);
    expect(unsharedSearches([{ name: "One search", searches: ["android tablets"] }], results)).toEqual([]);
  });
});

describe("a page's status", () => {
  const first = [{ domain: "ronins.co.uk", url: "https://www.ronins.co.uk/mobile-apps/" }, { domain: "other.com", url: "https://other.com/" }];

  test("you have it where Google shows that page on its first page, to improve where it doesn't, to write with no page", () => {
    expect(statusOf({ mainSearch: "mobile apps" }, { page: "/mobile-apps", have: true }, "ronins.co.uk", first, undefined)).toBe("HAVE");
    expect(statusOf({ mainSearch: "mobile apps" }, { page: "/apps/", have: true }, "ronins.co.uk", first, undefined)).toBe("IMPROVE");
    expect(statusOf({ mainSearch: "mobile apps" }, { page: null, have: false }, "ronins.co.uk", first, undefined)).toBe("WRITE");
  });

  test("Search Console's place where Google's first page isn't held, and had where there's no main search", () => {
    expect(statusOf({ mainSearch: "apps" }, { page: "/apps/", have: true }, "ronins.co.uk", undefined, { page: "/apps/", position: 6.2 })).toBe("HAVE");
    expect(statusOf({ mainSearch: "apps" }, { page: "/apps/", have: true }, "ronins.co.uk", undefined, { page: "/apps/", position: 14 })).toBe("IMPROVE");
    expect(statusOf({ mainSearch: null }, { page: "/case-study/x/", have: true }, "ronins.co.uk", undefined, undefined)).toBe("HAVE");
    expect(bareAddress("https://www.Ronins.co.uk/apps/")).toBe("ronins.co.uk/apps");
  });
});

describe("the links a map needs", () => {
  const p = (key: string, kind: LinkPage["kind"], group: string | null, depth: number, order: number, extra: Partial<LinkPage> = {}): LinkPage => ({
    key, name: key, kind, group, feeds: null, depth, order, searches: [`${key} search`, `${key} other`], page: `/${key}/`, status: "HAVE", ...extra,
  });
  const PAGES = [
    p("main", "SELLS", null, 1, 0),
    p("shopify", "SELLS", "Platforms", 2, 1),
    p("woocommerce", "SELLS", "Platforms", 2, 2),
    p("cost guide", "GUIDE", "Costs", 2, 3, { feeds: "main" }),
    p("speed guide", "GUIDE", "Costs", 2, 4, { feeds: "main", status: "WRITE", page: null }),
    p("Shopify vs WooCommerce", "GUIDE", "Platforms", 3, 5, { feeds: "shopify" }),
    p("shop case", "CASE_STUDY", "Platforms", 3, 6, { feeds: "shopify" }),
  ];

  test("each rule asks for its links, with words varied and had only where the page links in its words", () => {
    const links = linksFor(PAGES, new Map([["/shopify", new Set(["/main"])], ["/main", new Set(["/woocommerce"])]]));
    const key = (from: string, to: string) => links.find((link) => link.from === from && link.to === to);
    expect(key("shopify", "main")).toMatchObject({ rule: "MAIN", have: true });
    expect(key("main", "shopify")).toMatchObject({ rule: "MAIN", have: false });
    expect(key("main", "woocommerce")).toMatchObject({ rule: "MAIN", have: true });
    expect(key("cost guide", "main")).toMatchObject({ rule: "FEEDS" });
    expect(key("cost guide", "speed guide")).toMatchObject({ rule: "SIBLING", have: false });
    expect(key("shop case", "shopify")).toMatchObject({ rule: "WORK" });
    expect(key("shopify", "shop case")).toMatchObject({ rule: "WORK" });
    expect(key("main", "cost guide")).toMatchObject({ rule: "FEEDS" });
    expect(key("speed guide", "cost guide")).toMatchObject({ rule: "SIBLING" });
    expect(key("Shopify vs WooCommerce", "woocommerce")).toMatchObject({ rule: "COMPARE" });
    const toMain = links.filter((link) => link.to === "main").map((link) => link.words);
    expect(toMain.slice(0, 3)).toEqual(["main search", "main other", "main"]);
    expect(new Set(toMain.slice(0, 3)).size).toBe(3);
  });
});

describe("the plan by month", () => {
  test("pages to improve first, then the rest by searches a month with a page that sells counting half as much again", () => {
    const months = planOf([
      { key: "have", kind: "SELLS", status: "HAVE", volume: 9_000 },
      { key: "guide", kind: "GUIDE", status: "WRITE", volume: 140 },
      { key: "sells", kind: "SELLS", status: "WRITE", volume: 100 },
      { key: "improve", kind: "GUIDE", status: "IMPROVE", volume: 10 },
      { key: "case", kind: "CASE_STUDY", status: "WRITE", volume: null, backs: 290 },
    ], 2, "2026-12");
    // From the month after the map: the page to improve, then by weight (sells 150, case study 145, guide 140).
    expect([...months]).toEqual([["improve", "2027-01"], ["sells", "2027-01"], ["case", "2027-02"], ["guide", "2027-02"]]);
    expect(nextMonth("2026-12", 13)).toBe("2028-01");
  });
});

describe("how much a map covers", () => {
  test("the share of searches a month where Google shows the website, counting only searches checked", () => {
    const shown = new Map([["a", true], ["b", false]]);
    expect(coverOf([{ search: "a", volume: 300 }, { search: "b", volume: 100 }, { search: "c", volume: 900 }], (search) => shown.get(search))).toEqual({ share: 0.75, searches: 2, volume: 400 });
    expect(coverOf([{ search: "c", volume: 900 }], () => undefined)).toBeNull();
  });
});

describe("briefs", () => {
  const PAGE: BriefPage = {
    key: "shopify-agency", name: "Shopify agency", kind: "SELLS", status: "IMPROVE", group: "Platforms", feedsName: null,
    searches: [{ search: "shopify agency", volume: 900 }, { search: "shopify experts", volume: 300 }], questions: ["What does a Shopify agency do?"],
    related: ["shopify partners uk", "shopify developers"], page: "/shopify/", headings: ["H1 Shopify"],
  };

  test("keeps Google's questions and the words as given, and drops anything else", () => {
    const { briefs, faults } = checkBriefs({ briefs: [{
      name: "shopify agency", who: "Shop owners who want help to sell more online.", headings: ["What we do", "Our work", "Prices", "Ask us"],
      questions: ["What does a Shopify agency do?", "A made up question?"], words: ["shopify agency", "shopify experts", "Shopify Partners UK", "shopify developers", "made up words"],
      proof: ["A named client's sales", "Reviews"], change: ["Add prices", "Add a client's result"],
    }] }, [PAGE]);
    expect(faults).toEqual([]);
    const brief = briefs.get("shopify-agency")!;
    expect(brief.questions).toEqual(["What does a Shopify agency do?"]);
    expect(brief.words).toEqual(["shopify agency", "shopify experts", "shopify partners uk", "shopify developers"]);
    expect(brief.writtenFor).toBe(writtenFor(PAGE));
  });

  test("a builder's word in a change, a proof or who is sent back, as a heading may name SEO", () => {
    const { faults } = checkBriefs({ briefs: [{
      name: "Shopify agency", who: "Shop owners who want help to sell more online.", headings: ["SEO for Shopify", "Our work", "Prices", "Ask us"],
      words: ["shopify agency", "shopify experts", "shopify partners uk", "shopify developers"], proof: ["A named client's sales", "Reviews"],
      change: ["Shorten the long opening H2 into a plain heading", "Add a client's result"],
    }] }, [PAGE]);
    expect(faults).toEqual(['"Shopify agency" says "H2" in "Shorten the long opening H2 into a plain heading". Say it in a shop owner\'s words, such as "heading" or "button".']);
  });

  test("a missing brief, too few headings, no proof and no change are faults", () => {
    const { faults } = checkBriefs({ briefs: [{ name: "Shopify agency", who: "Shop owners.", headings: ["One"], words: [] }] }, [PAGE, { ...PAGE, key: "other", name: "Other page" }]);
    const said = faults.join("\n");
    expect(said).toMatch(/1 headings/);
    expect(said).toMatch(/kinds of proof/);
    expect(said).toMatch(/needs 2 to 6 changes/);
    expect(said).toMatch(/"Other page" has no brief/);
  });
});
