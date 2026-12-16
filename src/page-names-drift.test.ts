import path from "path";
import { describe, expect, test } from "vitest";
import { pageAddress, shortAddress } from "@/convex/utils/urlParts";
import { readRepoFile, relativePath, repoRoot, walkFiles } from "./test/driftUtils";

/**
 * A page is named by its address (Anthony, 16 December 2026, holding Search Console's Pages, which showed "AI Agency |
 * Agent Automation Company | Lond…", beside Insights' Pages, which showed "/ai-agency/": "i thnk we need to chage the
 * page name to be this format over this one", then "all screens in the app to this standard").
 *
 * - Every screen writes a page's address one way (`pageAddress`): its path on the website's own host, the host too on
 *   any other, the section it links to kept, the home page "/". A chart's line name is the same, cut (`shortAddress`).
 * - A page that opens its own screen is drawn by `PageLinkCell` (`SiteCells.tsx`), small and blue, one line, its title
 *   on hover only. A page link written by hand with `RecordLinkCell` drifts from it a class at a time, as Search
 *   Console's white title, Clarity's 13px white address and Bing's title over its address each did.
 * - No screen names a page by its title: the title cell that did (`PageNameCell`) is gone, and a client screen never
 *   cuts a page's title for a chart (`shortTitle`), which the eye's own words may still do.
 */

/** Hrefs that open a page's own screen, as the screens build them. */
const PAGE_SCREEN = /"pages\/page"|"all-pages\/page"|kind: "(page|auditPage|aiPage)"|\b(pageHref|yourPageHref|groupSitePageHref|pageLink|generativeYourPagePath)\(|\blinks\.page\(/;

const clientScreens = () => walkFiles(path.join(repoRoot, "src/app/(dashboard)/app"), new Set([".tsx", ".ts"]))
  .map((file) => relativePath(file))
  .filter((file) => !/\.test\.tsx?$/.test(file));

describe("a page is named by its address", () => {
  test("an address is the path on the website's own host, the host too elsewhere, and the home page is /", () => {
    expect(pageAddress("https://www.ronins.co.uk/ai-services/ai-strategy/", "ronins.co.uk")).toBe("/ai-services/ai-strategy/");
    expect(pageAddress("https://www.ronins.co.uk/", "ronins.co.uk")).toBe("/");
    expect(pageAddress("https://ronins.co.uk/hub/x/#introduction", "www.ronins.co.uk")).toBe("/hub/x/#introduction");
    expect(pageAddress("https://www.rival.co.uk/ai-agency/", "ronins.co.uk")).toBe("rival.co.uk/ai-agency/");
    expect(pageAddress("https://www.ronins.co.uk/ai-agency/", "")).toBe("ronins.co.uk/ai-agency/");
    expect(pageAddress("https://www.ronins.co.uk/ai-agency/")).toBe("/ai-agency/");
    expect(pageAddress("/already/a/path/")).toBe("/already/a/path/");
    expect(shortAddress("https://www.ronins.co.uk/ai-software-development-company/", "ronins.co.uk")).toBe("/ai-software-development-com…");
    expect(shortAddress("https://www.ronins.co.uk/ai-agency/", "ronins.co.uk")).toBe("/ai-agency/");
    // The edges the audit of 16 December 2026 found: letters kept as "%C3%A9", a website given as a whole address or a
    // Search Console property, an address written without "https://", a query, http and a port.
    expect(pageAddress("https://www.morehandles.co.uk/caf%C3%A9/menu", "morehandles.co.uk")).toBe("/café/menu");
    expect(pageAddress("https://www.ronins.co.uk/ai-agency/", "https://www.ronins.co.uk/")).toBe("/ai-agency/");
    expect(pageAddress("https://www.ronins.co.uk/ai-agency/", "sc-domain:ronins.co.uk")).toBe("/ai-agency/");
    expect(pageAddress("ronins.co.uk/ai-agency/", "ronins.co.uk")).toBe("/ai-agency/");
    expect(pageAddress("rival.co.uk/ai-agency/", "ronins.co.uk")).toBe("rival.co.uk/ai-agency/");
    expect(pageAddress("https://www.ronins.co.uk/search?q=brass", "ronins.co.uk")).toBe("/search?q=brass");
    expect(pageAddress("http://ronins.co.uk:8080/a", "ronins.co.uk")).toBe("/a");
    expect(pageAddress("/caf%C3%A9/")).toBe("/café/");
    expect(pageAddress("/bad%E0%A4%A/")).toBe("/bad%E0%A4%A/");
    expect(pageAddress("not a page")).toBe("not a page");
    expect(shortAddress("https://www.ronins.co.uk/caf%C3%A9-caf%C3%A9-caf%C3%A9-caf%C3%A9-caf%C3%A9/", "ronins.co.uk")).toBe("/café-café-café-café-café/");
    expect(shortAddress("https://www.ronins.co.uk/caf%E9-caf%E9-caf%E9-caf%E9-caf%E9-caf%E9/", "ronins.co.uk")).toBe("/caf%E9-caf%E9-caf%E9-caf…");
  });

  test("a page that opens its own screen is drawn by PageLinkCell, never a link written by hand", () => {
    // Each link read whole, however many lines it's written over. A cell or a row's name is cut to one line; a page's
    // address linked inside a sentence stays a plain link.
    const byHand = clientScreens().flatMap((file) => {
      const source = readRepoFile(file);
      return [...source.matchAll(/<RecordLinkCell\b[\s\S]*?<\/RecordLinkCell>/g)]
        .filter((link) => PAGE_SCREEN.test(link[0]) && /\bcut\b/.test(link[0]))
        .map((link) => `${file}:${source.slice(0, link.index).split("\n").length}`);
    });
    expect(byHand, "Draw the page with <PageLinkCell href page title /> (SiteCells.tsx): its address, small and blue, its title on hover.").toEqual([]);
  });

  test("a table sorts its pages by their addresses, as it names them", () => {
    // Google Analytics' Conversions pages showed addresses and sorted A to Z by title (the audit, 16 December 2026).
    const byTitle = clientScreens().flatMap((file) => readRepoFile(file).split("\n")
      .map((line, at) => ({ line, at }))
      // A download's own Title column writes the title, which is right.
      .filter(({ line }) => [...line.matchAll(/(\{[^{}]*?)\b(value|name):\s*\(row(: [A-Za-z]+)?\)\s*=>\s*row\.title\s*\?\?/g)].some((match) => !/[.("]title"\)|"Title"/.test(match[1])))
      .map(({ at }) => `${file}:${at + 1}`));
    expect(byTitle, "Sort a page by its address, the name the table shows (pathOf, pageAddress), never its title.").toEqual([]);
  });

  test("no screen names a page by its title", () => {
    const files = walkFiles(path.join(repoRoot, "src"), new Set([".tsx", ".ts"])).map((file) => relativePath(file)).filter((file) => !/\.test\.tsx?$/.test(file));
    const titleCell = files.filter((file) => /\bPageNameCell\b/.test(readRepoFile(file)));
    const titleNames = clientScreens().filter((file) => /\bshortTitle\(/.test(readRepoFile(file)));
    expect(titleCell, "PageNameCell named a page by its title: use PageLinkCell.").toEqual([]);
    expect(titleNames, "A chart names a page by its address (shortAddress), never its title.").toEqual([]);
  });
});
