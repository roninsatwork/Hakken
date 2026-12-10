import { describe, expect, test } from "vitest";

import { ownPageIndex, type OwnPage } from "./topicOwnPages";
import { pageAsk, pickFrom, searchAsk, searchesOnPage, settledBySearches, tornBetween, type PageSaid } from "./topicPagePick";
import type { PagePick } from "./topicSteps";

/** What Jev is asked to pick a topic's page, and what its answer means. */

const page = (address: string, title?: string): OwnPage => ({ page: address, kind: "SERVICE", clicks: 0, seen: true, ...(title ? { title } : {}) });
const INDEX = ownPageIndex([page("/boiler-repair/", "Boiler Repair"), page("/new-boilers/")]);
const business = { address: "plumbs.example", does: "Plumbing in Leeds" };
const BY_RULES: PagePick = { kind: "PAGE", page: "/new-boilers/" };
const said = (choice: string, sure = true): PageSaid => ({ choice, sure, likely: [] });

describe("a topic's page, asked of Jev", () => {
  test("the most typed searches come first, and each page comes with its title where one is known", () => {
    const ask = pageAsk("boilers", [{ keyword: "fix boiler", volume: 10 }, { keyword: "boiler repair", volume: 90 }], null, INDEX, business);
    expect(ask?.state).toEqual({ business, searches: ["boiler repair", "fix boiler"] });
    expect(ask?.pages).toEqual([{ page: "/boiler-repair/", title: "Boiler Repair" }, { page: "/new-boilers/", title: null }]);
  });

  test("a website with no page to pick from isn't asked about", () => {
    expect(pageAsk("boilers", [{ keyword: "boiler", volume: 1 }], null, ownPageIndex([]), business)).toBeNull();
  });

  test("a search is asked about with the page's address and title", () => {
    expect(searchAsk("k", "boiler repair", "/boiler-repair/", INDEX, business).state).toEqual({ business, page: { address: "/boiler-repair/", title: "Boiler Repair" }, search: "boiler repair" });
    expect(searchAsk("k", "boiler", "/new-boilers/", INDEX, business).state.page).toEqual({ address: "/new-boilers/" });
  });
});

describe("what Jev's answer means", () => {
  test("a sure answer is the page, a new page, or no step", () => {
    expect(pickFrom(said("/boiler-repair/"), BY_RULES)).toEqual({ kind: "PAGE", page: "/boiler-repair/" });
    expect(pickFrom(said("new-page"), BY_RULES)).toEqual({ kind: "NEW" });
    expect(pickFrom(said("not-sold"), BY_RULES)).toEqual({ kind: "WAIT" });
    expect(pickFrom(said("other"), BY_RULES)).toEqual({ kind: "WAIT" });
  });

  test("with no answer code's own pick stands, and an answer Jev isn't sure of waits", () => {
    expect(pickFrom(null, BY_RULES)).toEqual(BY_RULES);
    expect(pickFrom(said("/boiler-repair/", false), BY_RULES)).toEqual({ kind: "WAIT" });
  });
});

test("a step names only searches that plainly belong on the page, and a page most don't belong on gets none", () => {
  const likely: Record<string, number> = { "boiler repair": 0.9, "fix boiler": 0.6, "other plumber ltd": 0.1 };
  const of = (search: string) => likely[search] ?? null;
  expect(searchesOnPage(["boiler repair", "other plumber ltd", "fix boiler"], of)).toEqual(["boiler repair"]);
  expect(searchesOnPage(["boiler repair", "other plumber ltd"], of)).toEqual([]);
  expect(searchesOnPage(["boiler repair", "never asked"], of)).toEqual(["boiler repair", "never asked"]);
});

describe("a topic Jev was torn over", () => {
  const torn = (...likely: [string, number][]): PageSaid => ({ choice: likely[0]?.[0] ?? "", sure: false, likely: likely.map(([choice, value]) => ({ choice, value })) });

  test("it's between two pages only where Jev leaned to one", () => {
    expect(tornBetween(torn(["/ai-agency/", 0.6], ["/ai-consultancy/", 0.28], ["/ai-services/", 0.1]))).toEqual(["/ai-agency/", "/ai-consultancy/"]);
    expect(tornBetween(torn(["/ai-agency/", 0.6], ["new-page", 0.4]))).toEqual(["/ai-agency/"]);
    expect(tornBetween(torn(["/products/", 0.32], ["/software/", 0.26]))).toEqual([]);
    expect(tornBetween(torn(["not-sold", 0.6], ["/software/", 0.26]))).toEqual([]);
    expect(tornBetween(said("/ai-agency/"))).toEqual([]);
    expect(tornBetween(null)).toEqual([]);
  });

  test("its searches settle which, and no page is settled on where none may be named", () => {
    const likely: Record<string, number> = { "/a/ one": 0.75, "/a/ two": 0.6, "/b/ one": 0.9, "/b/ two": 0.8 };
    const of = (address: string, search: string) => likely[`${address} ${search}`] ?? null;
    expect(settledBySearches(["/a/", "/b/"], ["one", "two"], of)).toEqual({ page: "/b/", searches: ["one", "two"] });
    expect(settledBySearches(["/a/"], ["two"], of)).toBeNull();
    expect(settledBySearches([], ["one"], of)).toBeNull();
  });
});
