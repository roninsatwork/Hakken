import { describe, expect, test } from "vitest";
import { addressFit, candidatesFor, checkMap, clientNamed, isHad, mapPrompt, matchText, mayHave, oneClaimEach, pageKeyOf, sortOf, volumeOf, wordsOf, type MatchedRow, type OwnPageFacts } from "./topicalMaps";

/** Topical Maps' rules with no database: the specialist's answer checked, and the website's pages set against the map. */

const WHY = "People search for this by name. It helps them find you.";
const page = (name: string, kind: string, under: string | null, searches: string[] = [], why = WHY) => ({ name, kind, under, searches, why });
const GOOD = {
  pages: [
    page("Mobile apps", "SELLS", null, ["mobile app developers"]),
    page("iPhone app development", "SELLS", "Mobile apps", ["iphone app development"]),
    page("How much does an iPhone app cost", "GUIDE", "iPhone app development", ["how much does an iphone app cost"]),
    page("An app we built", "CASE_STUDY", "Mobile apps"),
  ],
};

describe("checkMap", () => {
  test("reads three levels under one main page, keyed by name, with no fault", () => {
    const { pages, faults } = checkMap(GOOD, "Mobile apps");
    expect(faults).toEqual([]);
    expect(pages.map((row) => [row.key, row.depth, row.parentKey])).toEqual([
      ["mobile-apps", 1, null],
      ["iphone-app-development", 2, "mobile-apps"],
      ["how-much-does-an-iphone-app-cost", 3, "iphone-app-development"],
      ["an-app-we-built", 2, "mobile-apps"],
    ]);
  });

  test("leaves out a guide nobody searches for, a page twice, a long name and one under a guide, saying why", () => {
    const { pages, faults } = checkMap({
      pages: [
        ...GOOD.pages,
        page("Why apps matter", "GUIDE", "Mobile apps", []),
        page("Mobile Apps", "SELLS", "Mobile apps", ["apps"]),
        page("A".repeat(60), "SELLS", "Mobile apps", ["apps"]),
        page("Under a guide", "CASE_STUDY", "How much does an iPhone app cost"),
      ],
    }, "Mobile apps");
    expect(pages).toHaveLength(4);
    expect(faults.join("\n")).toMatch(/guide with no search/);
    expect(faults.join("\n")).toMatch(/on the map twice/);
    expect(faults.join("\n")).toMatch(/60 characters/);
    expect(faults.join("\n")).toMatch(/nothing goes under one/);
  });

  test("asks for a case study, the main page first, plain words and no dashes", () => {
    const { faults } = checkMap({
      pages: [
        page("How apps work", "GUIDE", null, ["how apps work"]),
        page("Android apps", "SELLS", "How apps work", ["android apps"], "Android apps — they are popular."),
        page("Enterprise mobility", "SELLS", "How apps work", ["mobility"], "Organisations increasingly operationalise sophisticated enterprise mobility infrastructure considerations."),
      ],
    }, "Mobile apps");
    expect(faults.join("\n")).toMatch(/isn't the main page/);
    expect(faults.join("\n")).toMatch(/dash between ideas/);
    expect(faults.join("\n")).toMatch(/Write it for a 12 year old/);
    expect(faults.join("\n")).toMatch(/no case study/);
  });

  test("an answer with no pages is a fault, never a map", () => {
    expect(checkMap({ pages: [] }, "AI")).toEqual({ pages: [], faults: ["The answer held no pages."] });
    expect(checkMap("not json", "AI").pages).toEqual([]);
  });
});

describe("the website's pages set against a page on the map", () => {
  const shown = (entries: Array<[string, number]>) => new Map(entries.map(([search, impressions]) => [search, { impressions, position: 12 }]));
  const OWN: OwnPageFacts[] = [
    { page: "/", title: "Home", searches: shown([["iphone app development", 900]]) },
    { page: "/mobile-app-developers/", title: "Mobile App Developers", searches: shown([["iphone app development", 40], ["mobile app developers", 300]]) },
    { page: "/iphone-apps/", title: "iPhone apps", searches: new Map() },
    { page: "/branding/", title: "Branding", searches: new Map() },
  ];

  test("the page Google showed for its searches first, then the one whose name matches, never the home page", () => {
    expect(candidatesFor({ name: "iPhone app development", searches: ["iphone app development"] }, OWN)).toEqual(["/mobile-app-developers/", "/iphone-apps/"]);
    expect(candidatesFor({ name: "Logo design", searches: ["logo design"] }, OWN)).toEqual([]);
  });

  test("an address that names the page comes before one Google showed for more of its searches", () => {
    // Ronins' first map (11 December 2026): Jev was asked about /ai-services/ai-strategy/ for "AI agency", never /ai-agency/.
    const own: OwnPageFacts[] = [
      { page: "/ai-services/ai-strategy/", title: "AI strategy", searches: shown([["ai agency", 50], ["ai services", 80]]) },
      { page: "/ai-agency/", title: "AI agency", searches: new Map() },
      { page: "/hub/what-is-an-ai-agency/", title: "What is an AI agency", searches: shown([["ai agency", 90], ["ai services", 10]]) },
    ];
    expect(candidatesFor({ name: "AI agency", kind: "SELLS", searches: ["ai agency", "ai services"] }, own)[0]).toBe("/ai-agency/");
    // A guide's article comes first for a guide.
    expect(candidatesFor({ name: "What is an AI agency", kind: "GUIDE", searches: ["ai agency"] }, own)[0]).toBe("/hub/what-is-an-ai-agency/");
  });

  test("a page that sells is never had by an article or a project's page", () => {
    expect(mayHave("SELLS", "/hub/brand-audit/")).toBe(false);
    expect(mayHave("SELLS", "/case-study/globium/")).toBe(false);
    expect(mayHave("SELLS", "/brand-design-agency/")).toBe(true);
    expect(mayHave("GUIDE", "/web-project-scope-the-foundation-of-success/")).toBe(true);
    expect(mayHave("CASE_STUDY", "/treasure-trails/")).toBe(true);
  });

  test("a page's Page classification says its sort first, and its address only where it isn't classified", () => {
    // An article section's page, had as Ronins' "Mobile app development" page on the second map (11 December 2026).
    expect(mayHave("SELLS", "/mobile-app-insights/development/")).toBe(false);
    expect(mayHave("SELLS", "/mobile-app-insights/development/", "ARTICLE")).toBe(false);
    // A guide at the top of the website is told apart by its classification.
    expect(sortOf("/internal-external-stakeholders-identification/")).toBe("SELLS");
    expect(sortOf("/internal-external-stakeholders-identification/", "ARTICLE")).toBe("GUIDE");
    expect(sortOf("/web-design-surrey/", "LOCATION")).toBe("SELLS");
    expect(sortOf("/case-study/conterra/", "UNJUDGED")).toBe("CASE_STUDY");
    expect(sortOf("/case-study-category/apps/")).toBe("CASE_STUDY");
    // A page about the company is no page of the map.
    expect(sortOf("/about/", "ABOUT")).toBeNull();
    expect(mayHave("GUIDE", "/about/", "ABOUT")).toBe(false);
  });

  test("a guide's page named by its address comes first, wherever it sits", () => {
    const own: OwnPageFacts[] = [
      { page: "/hub/native-vs-cross-platform-apps/", title: "Native vs cross platform apps", classed: "ARTICLE", searches: shown([["internal and external stakeholders", 12]]) },
      { page: "/internal-external-stakeholders-identification/", title: "Internal And External Stakeholders", classed: "ARTICLE", searches: shown([]) },
    ];
    expect(candidatesFor({ name: "Internal and external stakeholders", kind: "GUIDE", searches: ["internal and external stakeholders"] }, own)[0]).toBe("/internal-external-stakeholders-identification/");
  });

  test("a case study is had at the page of the client it names, and never at the case studies' own list", () => {
    expect(clientNamed("Conterra AI threat intelligence", "/case-study/conterra/")).toBe(true);
    expect(clientNamed("Clearstone Energy web design", "/case-study/clearstone-energy/")).toBe(true);
    expect(clientNamed("SEO Case Study", "/case-study/")).toBe(false);
    expect(clientNamed("Shopify store client case study", "/case-study/page/2/")).toBe(false);
    expect(clientNamed("Two Chics website", "/case-study/clearstone-energy/")).toBe(false);
    expect(clientNamed("Treasure Trails app platform case study", "/case-study-category/apps/")).toBe(false);
    // A case study is never had by an article, whatever Jev says.
    expect(isHad({ name: "Digital Marketing Case Study", kind: "CASE_STUDY" }, { page: "/web-design-insights/digital-marketing/", classed: "UNJUDGED" }, 0.55, 0.5)).toBe(false);
    const caseStudy = { name: "Montreaux Homes website", kind: "CASE_STUDY" as const };
    expect(isHad(caseStudy, { page: "/case-study/montreaux-homes/", classed: "CASE_STUDY" }, 0.18, 0.5)).toBe(true);
    // A client's page that isn't a project's page counts only on Jev's yes.
    expect(isHad({ name: "Treasure Trails platform", kind: "CASE_STUDY" }, { page: "/treasure-trails/", classed: "UNJUDGED" }, 0.24, 0.5)).toBe(false);
    expect(isHad({ name: "Brand audit service", kind: "SELLS" }, { page: "/hub/brand-audit/", classed: "ARTICLE" }, 0.95, 0.5)).toBe(false);
    expect(isHad({ name: "AI agency", kind: "SELLS" }, { page: "/ai-agency/", classed: "SERVICE" }, 0.92, 0.5)).toBe(true);
  });

  test("an address names a page when it holds every word of the name, and counts the words it adds", () => {
    expect(addressFit("AI agency", "/ai-agency/")).toEqual({ named: true, extra: 0 });
    expect(addressFit("Web design", "/web-design-london/")).toEqual({ named: true, extra: 1 });
    expect(addressFit("SEO Agency Surrey", "/seo-agency/").named).toBe(false);
  });

  test("one page of the website is had by one page of a key topic's map", () => {
    const row = (name: string, page: string, sure: number, extra: Partial<MatchedRow> = {}): MatchedRow => ({ groupKey: "marketing", name, depth: 2, status: "HAVE", page, sure, from: "HAKKEN", ...extra });
    const rows = [
      row("SEO Agency Surrey", "/seo-agency/", 0.95),
      row("SEO Agency", "/seo-agency/", 0.9),
      row("Conversion Rate Optimisation", "/cro-agency/", 0.8),
      row("Digital Strategy Agency", "/digital-strategy-agency/", 0.9),
      row("Digital strategy agency", "/digital-strategy-agency/", 0.9, { groupKey: "strategy" }),
    ];
    expect(oneClaimEach(rows)).toBe(1);
    // The page its address names keeps it, though Jev was surer of the other.
    expect(rows.map((each) => each.status)).toEqual(["WRITE", "HAVE", "HAVE", "HAVE", "HAVE"]);
    // The page stays as the one moved's closest.
    expect(rows[0].page).toBe("/seo-agency/");
  });

  // Mobile apps' first full map (11 December 2026): the main page's name doesn't name /mobile-app-developers/, but its main
  // search does, so it keeps the page and the smaller page is to write.
  test("a page's main search names an address too, so a key topic's main page keeps its own page", () => {
    const rows: MatchedRow[] = [
      { groupKey: "mobile-apps", name: "Mobile app development", depth: 1, status: "HAVE", page: "/mobile-app-developers/", sure: 0.87, from: "HAKKEN", mainSearch: "mobile app developers" },
      { groupKey: "mobile-apps", name: "Custom mobile app developers", depth: 2, status: "HAVE", page: "/mobile-app-developers/", sure: 0.84, from: "HAKKEN", mainSearch: "custom mobile app developers" },
    ];
    expect(oneClaimEach(rows)).toBe(1);
    expect(rows.map((each) => each.status)).toEqual(["HAVE", "WRITE"]);
  });

  test("a person's own choice stands, and wins the page from Jev's", () => {
    const rows: MatchedRow[] = [
      { groupKey: "ai", name: "AI agency", depth: 1, status: "HAVE", page: "/ai-agency/", sure: 0.99, from: "HAKKEN" },
      { groupKey: "ai", name: "AI agency in London", depth: 2, status: "HAVE", page: "/ai-agency/", sure: null, from: "PERSON" },
    ];
    expect(oneClaimEach(rows)).toBe(1);
    expect(rows.map((each) => each.status)).toEqual(["WRITE", "HAVE"]);
  });

  test("Jev reads both pages and what Google showed the website's for", () => {
    const words = matchText({ name: "iPhone app development", kind: "SELLS", searches: ["iphone app development"], why: WHY }, "Mobile apps", OWN[1], OWN[1].page);
    expect(words).toContain('"iPhone app development", a page that sells, in the key topic Mobile apps');
    expect(words).toContain("/mobile-app-developers/ | Mobile App Developers");
    expect(words).toContain("mobile app developers (12)");
  });

  test("a word and its plural are one, and small words don't count", () => {
    expect([...wordsOf("The apps for developers")]).toEqual(["app", "developer"]);
  });
});

test("a page's key is its name as an address, and a page's searches a month are none yet until one has a figure", () => {
  expect(pageKeyOf("UX & design: a guide")).toBe("ux-and-design-a-guide");
  expect(volumeOf([{}, {}])).toBeNull();
  expect(volumeOf([{ volume: 0 }, {}, { volume: 30 }])).toBe(30);
});

test("the specialist is told the key topic, the website's pages and the searches, and the faults when asked again", () => {
  const prompt = mapPrompt({ business: "An app studio", host: "ours.example", topic: { name: "Mobile apps", covers: "iPhone and Android apps" }, ownPages: ["/apps/ | Apps"], searches: [{ search: "app developers", volume: 880 }] }, ["No case study."]);
  expect(prompt).toContain("Key topic: Mobile apps. It covers: iPhone and Android apps");
  expect(prompt).toContain("/apps/ | Apps");
  expect(prompt).toContain("app developers (880)");
  expect(prompt).toContain("- No case study.");
});
