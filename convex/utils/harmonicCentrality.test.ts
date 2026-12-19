import { describe, expect, test } from "vitest";
import { addressesOf, middle, pathKey, reachOfPages, type LinkPageIn } from "./harmonicCentrality";

/**
 * A made-up website of six pages, worked out by hand.
 *
 *   home links to services and blog. services links to apps. blog links to apps and to itself, and to services by its old
 *   address. apps links to home. contact is only in the menu. lost is linked from nowhere.
 */
const page = (path: string, depth: number | null, links: Array<[string, string]>, more: Partial<LinkPageIn> = {}): LinkPageIn => ({ page: path, depth, inbound: 6, read: true, links: links.map(([to, words]) => ({ to, words })), ...more });
const SITE: LinkPageIn[] = [
  page("/", 0, [["/services/", "What we do"], ["/blog/", "Read more"]]),
  page("/services/", 1, [["/apps/", ""], ["/apps", "mobile apps"]]),
  page("/blog/", 1, [["/apps/?ref=blog", "apps"], ["/blog/#top", "Top"], ["/what-we-do/", "our services"]]),
  page("/apps/", 2, [["/", "Home"]]),
  page("/contact/", 1, []),
  page("/lost/", null, [], { inbound: 0 }),
];
const REDIRECTS = new Map([["/what-we-do", "/our-services/"], ["/our-services", "/services/"]]);
const reach = (pages = SITE, whole = true) => new Map(reachOfPages(pages, REDIRECTS, { opened: 6, whole }).map((each) => [each.page, each]));

describe("how easy each page is to get to", () => {
  test("each page that links to it counts once, by its words, an old address as where it lands and never itself", () => {
    const site = reach();
    expect(site.get("/apps/")).toMatchObject({ links: 2, from: [{ page: "/blog/", words: "apps" }, { page: "/services/", words: "mobile apps" }] });
    expect(site.get("/services/")).toMatchObject({ links: 2, from: [{ page: "/", words: "What we do" }, { page: "/blog/", words: "our services" }] });
    expect(site.get("/blog/")).toMatchObject({ links: 1, from: [{ page: "/", words: "Read more" }] });
  });

  test("clicks are the fewest from every other page, and centrality adds up 1 ÷ clicks", () => {
    const site = reach();
    // To apps: services and blog 1 click, home 2. 1 + 1 + ½.
    expect(site.get("/apps/")).toMatchObject({ score: 2.5, clicks: [2, 1, 0, 0] });
    // To services: home and blog 1 click, apps 2 (apps, home, services).
    expect(site.get("/services/")).toMatchObject({ score: 2.5, clicks: [2, 1, 0, 0] });
    // To home: apps 1, services and blog 2.
    expect(site.get("/")).toMatchObject({ score: 2, clicks: [1, 2, 0, 0] });
    // To blog: home 1, apps 2, services 3. 1 + ½ + ⅓.
    expect(site.get("/blog/")).toMatchObject({ score: 1.833, clicks: [1, 1, 1, 0] });
    // Contact and lost have no way there in anyone's words.
    expect(site.get("/contact/")).toMatchObject({ score: 0, clicks: [0, 0, 0, 0], menuOnly: 5 });
    expect(site.get("/apps/")?.menuOnly).toBe(2);
  });

  test("the easiest page is 1st, and pages that score the same share a place", () => {
    const site = reach();
    expect(["/apps/", "/services/", "/", "/blog/", "/contact/", "/lost/"].map((path) => site.get(path)?.rank)).toEqual([1, 1, 3, 4, 5, 5]);
  });

  test("a page four clicks away or more is in the last count", () => {
    const chain = ["/a/", "/b/", "/c/", "/d/", "/e/", "/f/"].map((path, index, all) => page(path, index, index + 1 < all.length ? [[all[index + 1], "next"]] : []));
    expect(reach(chain).get("/f/")?.clicks).toEqual([1, 1, 1, 2]);
  });

  test("the kinds of page with no links are never mixed up", () => {
    expect(reach().get("/contact/")?.noLinks).toBe("MENU");
    expect(reach().get("/lost/")?.noLinks).toBe("NONE");
    expect(reach().get("/apps/")?.noLinks).toBeNull();
    // One page the sitemap leaves out links to it: not the menu, which is on every page.
    expect(reach(SITE.map((each) => (each.page === "/contact/" ? { ...each, inbound: 1 } : each))).get("/contact/")?.noLinks).toBe("OTHER");
    // The audit stopped early, so nothing can be said of a page it never reached.
    expect(reach(SITE, false).get("/lost/")?.noLinks).toBe("UNKNOWN");
    // A page not read may hold the link.
    const partly = SITE.map((each) => (each.page === "/services/" ? { ...each, read: false } : each));
    expect(reach(partly).get("/contact/")?.noLinks).toBe("UNKNOWN");
  });

  test("a page not read gives no links and isn't counted among the pages that can't get there", () => {
    const partly = SITE.map((each) => (each.page === "/services/" ? { ...each, read: false } : each));
    const site = reach(partly);
    expect(site.get("/apps/")).toMatchObject({ links: 1, clicks: [1, 1, 0, 0], menuOnly: 2 });
    expect(site.get("/services/")).toMatchObject({ read: false, links: 2 });
  });

  test("the map's line goes to a page one click nearer home, and a page with none has no line", () => {
    const site = reach();
    expect(site.get("/blog/")?.via).toBe("/");
    expect(site.get("/apps/")?.via).toBe("/services/");
    expect(site.get("/")?.via).toBeNull();
    expect(site.get("/lost/")?.via).toBeNull();
  });

  test("a page the audit didn't reach is one click past the nearest page that links to it", () => {
    const deep = SITE.map((each) => (each.page === "/apps/" ? { ...each, depth: null } : each));
    expect(reach(deep).get("/apps/")).toMatchObject({ depth: 2, via: "/services/" });
    expect(reach(deep).get("/lost/")?.depth).toBeNull();
  });

  test("old addresses that go round in a circle are given up on", () => {
    const circle = new Map([["/x", "/y/"], ["/y", "/x/"]]);
    expect(reachOfPages([page("/", 0, [["/x/", "x"]]), page("/a/", 1, [])], circle, { opened: 2, whole: true })[1].links).toBe(0);
  });
});

test("a page's address is one page however it's written", () => {
  expect([pathKey("/shop/?page=2"), pathKey("/shop#top"), pathKey("/"), pathKey(""), pathKey("/Shop/"), pathKey("/caf%C3%A9/")]).toEqual(["/shop", "/shop", "/", "/", "/shop", "/café"]);
  expect(addressesOf("www.ronins.example", "/a/", "https://www.ronins.example/a/")).toEqual(["https://www.ronins.example/a/", "https://ronins.example/a/"]);
  expect([middle([]), middle([3]), middle([4, 1, 2, 3])]).toEqual([null, 3, 2]);
});

test("a website of 5,000 pages is worked out quickly", () => {
  const many = Array.from({ length: 5_000 }, (_, index) => page(`/p${index}/`, index === 0 ? 0 : 2, Array.from({ length: 12 }, (_, link) => [`/p${(index * 31 + link * 97 + 1) % 5_000}/`, "a"] as [string, string])));
  const answer = reachOfPages(many, new Map(), { opened: 5_000, whole: true });
  expect(answer).toHaveLength(5_000);
  expect(answer[7].clicks.reduce((sum, count) => sum + count, 0) + answer[7].menuOnly).toBe(4_999);
});
