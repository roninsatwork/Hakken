import { describe, expect, test } from "vitest";
import { expectEyeHolds } from "@/src/test/eyeHolds";
import { readFixture } from "@/src/test/readFixture";
import { joinedPages, type CentralityFigures, type CentralityPage, type CentralityRead } from "@/src/app/(dashboard)/app/insights/_components/centrality/centralityPages";
import { auditPageEye, pageCentralityEye, pageLinkersEye, siteCentralityEye } from "./eyeData/centrality";
import { findingWords } from "./findings";
import { pageDataFor } from "./pageData";
import { pageFindings } from "./pageFindings";

/**
 * Harmonic centrality's eye (internal-links-build-plan-2026-12-19.md, phase 7), on ronins.co.uk's figures as dev held them
 * on 19 December 2026. None of the three screens has dates: each shows the newest read of the website's pages.
 */
const HELD = readFixture("roninsCentrality") as { pages: CentralityRead; figures: CentralityFigures; page: Parameters<typeof pageCentralityEye>[0] };
const PAGES = joinedPages(HELD.pages, HELD.figures);
const names = new Map(HELD.figures!.kinds.map((kind) => [kind.value, kind.label]));
const site = (pages: CentralityPage[], group: string | null = null, clicksKept = true) => siteCentralityEye(pages, { website: "ronins.example", group, month: "November 2026", clicksKept, nameOf: (kind) => names.get(kind) ?? "Unclassified", notRead: 0 });

function said(screen: string, data: unknown): string[] {
  expectEyeHolds(screen, data);
  const lines = pageFindings(screen, pageDataFor(data, screen)).map(findingWords);
  // `SHOW_FINDINGS=1 npx vitest run … --silent=false` prints the findings, to read them as a business owner would.
  if (process.env.SHOW_FINDINGS) console.log(`${screen}\n  ${lines.join("\n  ")}`);
  for (const line of lines) expect(line, line).not.toMatch(/undefined|NaN|null|\$|£/);
  return lines;
}

describe("Insights → Harmonic Centrality's eye", () => {
  test("finds the page Google sends people to that few of your pages link to, and at least four more things", () => {
    const lines = said("insights.centrality", site(PAGES));
    expect(lines.length, lines.join("\n")).toBeGreaterThanOrEqual(5);
    expect(lines.join("\n")).toMatch(/internal links/);
  });

  test("a group of the pages, and a website without Search Console, still find something", () => {
    const biggest = [...names.keys()].map((kind) => PAGES.filter((page) => page.kind === kind)).sort((left, right) => right.length - left.length)[0];
    expect(said("insights.centralityGroup", site(biggest, "Content hub")).length).toBeGreaterThanOrEqual(3);
    const without = said("insights.centrality", site(PAGES, null, false));
    expect(without.length).toBeGreaterThanOrEqual(3);
    expect(without.join("\n")).not.toMatch(/Google/);
  });

  test("a website with no pages counted hands it nothing", () => {
    expect(site([])).toBeNull();
  });
});

describe("a page's part, on Site audit and Insights", () => {
  test("its internal links are said beside a typical page's, on both screens", () => {
    const centrality = pageCentralityEye(HELD.page);
    expect(centrality).toMatchObject({ page: "/ai-agency/", internalLinks: 23, centralityPlace: 19, pagesCounted: 142 });
    for (const screen of ["visibility.auditPage", "insights.page"]) {
      expect(said(screen, { page: "/ai-agency/", centrality }).join("\n")).toMatch(/\/ai-agency\/.*internal links/);
    }
  });

  test("nothing is handed before a first read, or for a page that isn't counted", () => {
    expect(pageCentralityEye(null)).toBeNull();
    expect(pageCentralityEye({ ...HELD.page!, page: null })).toBeNull();
  });
});

describe("Site audit's own two screens", () => {
  // /ai-agency/ at the site audit of 2 December 2026.
  const audit = {
    day: "2026-12-02", score: 98.2, loadMs: 303, sizeBytes: 289_000, words: 2_353, textRate: 0.05, pagesAnswered: 160, redirectTo: null, duplicateMetaTags: ["generator"],
    typical: { score: 98.17, loadMs: 636, sizeBytes: 268_000, words: 1_806 },
    problems: [{ check: "Repeated meta tags", severity: "WARNING", pages: 160 }, { check: "Scripts or styles that hold up the page", severity: "WARNING", pages: 158 }, { check: "Little text for the page's size", severity: "WARNING", pages: 150 }, { check: "Images with no title", severity: "NOTICE", pages: 156 }],
    brokenLinks: [], insecureLinks: [], history: [{ day: "2026-11-02", errors: 0, warnings: 2, notices: 1 }, { day: "2026-12-02", errors: 0, warnings: 3, notices: 1 }],
  };

  test("a page's site audit finds its speed, its problems and its links, in the page's own units", () => {
    const data = auditPageEye("/ai-agency/", audit, HELD.page, (check) => check);
    const lines = said("visibility.auditPage", data);
    expect(lines.length, lines.join("\n")).toBeGreaterThanOrEqual(5);
    expect(lines.join("\n")).toMatch(/seconds to load 0\.3, against 0\.6/);
    // One number for internal links, never the audit's own with the menu in it.
    expect(JSON.stringify(data)).not.toMatch(/inbound|loadMs/i);
  });

  test("a page the audit has nothing against still has its figures and links", () => {
    const clean = auditPageEye("/ai-agency/", { ...audit, problems: [], history: [] }, HELD.page, (check) => check);
    expect(said("visibility.auditPage", clean).length).toBeGreaterThanOrEqual(3);
  });

  test("Pages linking here finds how many, the words they use most and where they are", () => {
    const linkers = HELD.page!.near.filter((each) => each.clicks === 1).map((each) => {
      const held = PAGES.find((page) => page.page === each.page)!;
      return { page: each.page, words: each.words ?? "", rank: held.rank, depth: held.depth };
    });
    const lines = said("visibility.auditLinkers", pageLinkersEye("/ai-agency/", linkers, HELD.page));
    expect(lines.length, lines.join("\n")).toBeGreaterThanOrEqual(4);
    expect(lines.join("\n")).toMatch(/Linking with the words “ai”/);
  });
});
