import { describe, expect, test } from "vitest";

import { choicesFor, ownForTopic, ownPageIndex, ownSells, type OwnPage } from "./topicOwnPages";

/** The pages a website already has for a topic, whether or not they rank: a shop's ranges and products, an agency's services. */

const page = (address: string, kind?: string, title?: string, seen = true): OwnPage => ({ page: address, clicks: 0, seen, ...(kind ? { kind } : {}), ...(title ? { title } : {}) });
const searched = (...keywords: Array<[string, number]>) => keywords.map(([keyword, volume]) => ({ keyword, volume }));

const PRODUCTS = [
  ...Array.from({ length: 20 }, (_, at) => page(`/oak-chair-${at}.html`, "PRODUCT", `Oak Chair ${at}`)),
  ...Array.from({ length: 3 }, (_, at) => page(`/reading-lamp-${at}.html`, "PRODUCT", `Brass Reading Lamp ${at}`)),
  page("/glass-vase.html", "PRODUCT", "Glass Vase"),
];
const SHOP = ownPageIndex([
  ...PRODUCTS,
  page("/chairs.html", "CATEGORY", "Chairs | The Shop"),
  page("/chairs/oak-chairs.html", "CATEGORY", "Oak Chairs | The Shop"),
  page("/lighting.html", "CATEGORY", "Lighting"),
  page("/lighting/table-lamps.html", undefined, "Table Lamps"),
  page("/lighting/glass-vase.html"),
  page("/lighting/old-lamp-jv2662.html"),
  page("/lighting/ranges-and-sets/harbour-brass-range.html", "CATEGORY", "Harbour Brass Range - Lamp Ranges"),
  page("/chairs/gone-chairs.html", "CATEGORY", "Gone Chairs", false),
  page("/blog/oak-chairs/", "ARTICLE", "Oak chairs"),
]);
const AGENCY = ownPageIndex([page("/", "HOME"), page("/brand-design-agency/", "SERVICE", "Brand Design Agency | London"), page("/web-support/", undefined, "Web Support"), page("/contact/", "CONTACT")]);

describe("the pages a website has for a topic", () => {
  test("a range page in the topic's own words is its page, so nobody asks for another", () => {
    const own = ownForTopic(SHOP, searched(["oak chairs", 900], ["chairs in oak", 300]));
    expect(own.pages[0]).toEqual({ page: "/chairs/oak-chairs.html", title: "Oak Chairs | The Shop", same: true });
    expect(own.pages.some((each) => /blog|gone/.test(each.page))).toBe(false);
  });

  test("one small search doesn't settle a topic's page", () => {
    expect(ownForTopic(SHOP, searched(["garden chairs", 900], ["oak chairs", 400])).pages.every((each) => !each.same)).toBe(true);
  });

  test("a page whose address and title hold a search between them is near it", () => {
    expect(ownForTopic(SHOP, searched(["harbour brass lamp", 500])).pages.map((each) => each.page)).toContain("/lighting/ranges-and-sets/harbour-brass-range.html");
  });

  test("a page nobody has judged inside a section is a range, unless it's a product's name", () => {
    expect([...SHOP.ranges].sort()).toEqual(["/chairs", "/chairs/oak-chairs", "/lighting", "/lighting/ranges-and-sets/harbour-brass-range", "/lighting/table-lamps"]);
    expect([...AGENCY.ranges].sort()).toEqual(["/brand-design-agency", "/web-support"]);
  });

  test("a shop gets a new page only for a thing it sells three of, and an agency for any service", () => {
    expect(ownForTopic(SHOP, searched(["brass reading lamp", 500]))).toMatchObject({ products: 3, mayBeNew: true });
    expect(ownForTopic(SHOP, searched(["glass vase", 500]))).toMatchObject({ products: 1, mayBeNew: false });
    expect(ownForTopic(AGENCY, searched(["python developers", 500]))).toEqual({ pages: [], products: 0, mayBeNew: true });
  });
});

describe("what the website shows the business sells", () => {
  const sells = (keywords: ReturnType<typeof searched>, ranking?: { page: string | null; ranked: number }) => ownSells(SHOP, ownForTopic(SHOP, keywords), keywords, ranking);

  test("its own page, three products or a range page ranking for it is proof enough", () => {
    expect(sells(searched(["oak chairs", 900]))).toBe(true);
    expect(sells(searched(["brass reading lamp", 500]))).toBe(true);
    const bulbs = searched(["bulb", 90], ["small bulb", 80], ["warm bulb", 70]);
    expect(sells(bulbs, { page: "/lighting.html", ranked: 3 })).toBe(true);
    expect(sells(bulbs, { page: "/glass-vase.html", ranked: 3 })).toBe(false);
    expect(sells(bulbs, { page: "/lighting.html", ranked: 1 })).toBe(false);
  });

  test("never where most of its searches are questions", () => {
    expect(sells(searched(["how to fix oak chairs", 900], ["oak chairs", 400]))).toBe(false);
  });
});

describe("the pages the writer chooses from", () => {
  test("an agency's are all of its services, and a shop's start with those nearest and the group's own section", () => {
    expect(choicesFor(AGENCY, [searched(["branding company", 500])], null).sort()).toEqual(["/brand-design-agency/", "/web-support/"]);
    const lighting = choicesFor(SHOP, [searched(["lamps", 500])], "lighting");
    expect(lighting.slice(0, 3).every((each) => each.startsWith("/lighting"))).toBe(true);
    expect(lighting).not.toContain("/glass-vase.html");
  });
});
