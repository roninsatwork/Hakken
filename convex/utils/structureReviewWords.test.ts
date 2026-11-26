import { describe, expect, test } from "vitest";
import { factsByKey } from "./insightFacts";
import { structureFacts, type ListRow, type ReviewInput } from "./structureReview";
import { checkLine, checkPages, checkPlan, checkSections, reviewFacts, sayFact, searchesOf } from "./structureReviewWords";

const row = (key: string, clicks: number, impressions: number, position: number, extra: Partial<ListRow> = {}): ListRow => ({ key, clicks, impressions, positionSum: position * impressions, ...extra });
const SITE = "https://shop.test";

const input: ReviewInput = {
  span: { from: "2025-11-26", to: "2026-11-25" }, recent: null, before: null, analytics: { from: "2025-11-26", to: "2026-11-25" },
  saleWord: "SALES", currency: "GBP",
  pages: [row(`${SITE}/door-handles`, 300, 60_000, 14, { top: "door handles" }), row(`${SITE}/door-handles/on-a-rose`, 120, 9_000, 9, { top: "door handles on a rose" })],
  recentPages: [], beforePages: [],
  keywords: [row("door handles", 200, 50_000, 14, { top: `${SITE}/door-handles`, volume: 49_500 }), row("door handles on a rose", 60, 4_000, 6, { top: `${SITE}/door-handles/on-a-rose`, volume: 1_300 })],
  pairs: [
    { keyword: "door handles", page: `${SITE}/door-handles`, clicks: 150, impressions: 40_000 },
    { keyword: "door handles", page: `${SITE}/door-handles/on-a-rose`, clicks: 50, impressions: 10_000 },
  ],
  landing: [{ path: "/door-handles/on-a-rose", visits: 2_400, sales: 24, worth: 609_700 }],
  kindOf: () => ({ id: "door", name: "Door handles" }),
  typeOf: () => "CATEGORY",
  titleOf: () => null,
};
const facts = structureFacts(input);
const keyed = factsByKey(reviewFacts(facts));

describe("the review's figures by key", () => {
  test("names the website's, each section's, each keyword's and each page's figures", () => {
    expect(keyed.get("site.clicks")?.value).toBe(420);
    expect(keyed.get("site.sales")?.value).toBe(24);
    expect(keyed.get("site.worth")).toMatchObject({ value: 6_097, unit: "money", currency: "GBP" });
    expect(keyed.get("sec.door.share")?.unit).toBe("percent");
    expect(keyed.get("kw.door handles.searches")?.value).toBe(49_500);
    expect(keyed.get("page./door-handles/on-a-rose.sales")?.value).toBe(24);
    expect(keyed.get("page./door-handles/on-a-rose.share.door handles")?.value).toBe(20);
  });

  test("leaves out the pages a writer isn't given", () => {
    const some = factsByKey(reviewFacts(facts, new Set(["/door-handles"])));
    expect(some.has("page./door-handles.clicks")).toBe(true);
    expect(some.has("page./door-handles/on-a-rose.clicks")).toBe(false);
  });

  test("says a share as so many in every 100", () => {
    expect(sayFact({ value: 18.4, unit: "percent" })).toBe("18 in every 100");
    expect(sayFact({ value: 0.4, unit: "percent" })).toBe("under 1 in every 100");
    expect(sayFact({ value: 6_097, unit: "money", currency: "GBP" })).toBe("£6,097");
  });
});

describe("the checks on every written line", () => {
  test("fills each key, and refuses a typed number, a key not held and a broken rule", () => {
    expect(checkLine("Google showed it [[page./door-handles.impressions]] times.", keyed)).toEqual({ text: "Google showed it 60,000 times.", faults: [] });
    expect(checkLine("Google showed it 60000 times.", keyed).faults[0]).toContain("types 60000");
    expect(checkLine("It got [[page./nowhere.clicks]] clicks.", keyed).faults[0]).toContain("names keys not given");
    expect(checkLine("Your pages do well — and sell.", keyed).faults[0]).toContain("No em dashes");
    expect(checkLine("", keyed).text).toBeNull();
    // The first real review wrote its dates as the facts' own numbers (26 November 2026).
    expect(checkLine("From 2025-11-20 to 2026-11-19, the blog won clicks.", keyed).faults.join(" ")).toContain("writes a date as numbers");
  });

  test("keeps the parts and pages that pass and lists what's wrong with the rest", () => {
    const sections = checkSections({ sections: [{ id: "stands", closed: "Your category pages lead.", paragraphs: ["They bring [[sec.door.share]] of your clicks."] }] }, ["stands", "sharing"], keyed);
    expect(sections.words).toEqual([{ id: "stands", closed: "Your category pages lead.", paragraphs: ["They bring 100 in every 100 of your clicks."] }]);
    expect(sections.faults).toEqual(["Part sharing is missing."]);
    const pages = checkPages({ pages: [{ path: "/door-handles", label: "MAYBE", found: "It leads.", do: ["Keep it."] }] }, ["/door-handles"], keyed);
    expect(pages.words).toEqual([]);
    expect(pages.faults[0]).toContain("KEEP, CHANGE or MERGE");
  });

  test("works out a plan step's searches from its pages and refuses a page that isn't reviewed", () => {
    const plan = {
      steps: [{ when: "FIRST", title: "Give each page its own keyword", sections: ["sharing"], issue: "Two pages share a keyword.", pages: ["/door-handles/on-a-rose"], tasks: ["Pick one page."] }],
      first: { says: ["One change helps most."], steps: [{ step: 1, words: "Give each page its own keyword." }] },
      tidy: ["Give every new page its own keyword."],
    };
    const checked = checkPlan(plan, facts, keyed);
    expect(checked.faults).toEqual([]);
    expect(checked.words?.steps[0].searches).toBe(searchesOf(facts, ["/door-handles/on-a-rose"]));
    expect(searchesOf(facts, ["/door-handles/on-a-rose"])).toBe(1_300 + 49_500);
    const wrong = checkPlan({ ...plan, steps: [{ ...plan.steps[0], pages: ["/somewhere"] }] }, facts, keyed);
    expect(wrong.words).toBeNull();
    expect(wrong.faults.join(" ")).toContain("/somewhere isn't one of the pages given.");
  });
});
