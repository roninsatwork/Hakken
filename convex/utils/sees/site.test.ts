import { describe, expect, test } from "vitest";
import { expectWords } from "@/src/test/seenWords";
import { auditPageSees, auditSees, overviewSees, problemSees } from "./site";

/** What Hakken sees on a website's own screens and the Websites list (discovery-detail-and-hakken-sees-plan.md §6). */
describe("Overview", () => {
  test("visits, searches and links over the dates chosen", () => {
    const box = overviewSees({
      before: { estimatedTraffic: 900, rankedKeywordsTotal: 1200, referringDomains: 120 },
      points: [{ estimatedTraffic: 840.4, rankedKeywordsTotal: 1150 }, { referringDomains: 112 }],
    });
    expect(box).toEqual({
      says: [{ code: "visitsDown", a: 60, b: 840 }, { code: "searchesDown", a: 50, b: 1150 }, { code: "linksDown", a: 8, b: 112 }],
      steps: [
        { code: "seeLosses", link: "newAndLostKeywords", to: { segment: "keywords/new-lost" } },
        { code: "seeLostLinks", link: "referringDomains", to: { segment: "backlinks/domains", filters: { status: "LOST" } } },
      ],
    });
    expectWords("overview", box);
  });

  test("growing, steady, and nothing held", () => {
    const up = overviewSees({ before: null, points: [{ estimatedTraffic: 100, rankedKeywordsTotal: 10, referringDomains: 5 }, { estimatedTraffic: 100, rankedKeywordsTotal: 12, referringDomains: 6 }] });
    expect(up).toEqual({
      says: [{ code: "visitsSteady", a: 100 }, { code: "searchesUp", a: 2, b: 12 }, { code: "linksUp", a: 1, b: 6 }],
      steps: [{ code: "seeTopPages", link: "topPages", to: { segment: "keywords/pages" } }],
    });
    expectWords("overview", up);
    expect(overviewSees({ before: null, points: [{ estimatedTraffic: 1 }] }).says).toEqual([{ code: "none" }]);
    expect(overviewSees(undefined).says).toEqual([{ code: "none" }]);
    expectWords("overview", { says: [{ code: "none" }, { code: "visitsUp", a: 1, b: 2 }], steps: [] });
  });
});

describe("Site audit", () => {
  const label = (check: string) => ({ no_description: "No description", broken_links: "Broken links" })[check] ?? check;

  test("the pages read and the score, and the worst problem — errors before warnings", () => {
    const box = auditSees({
      pagesCrawled: 240, onPageScore: 87, turnedAway: null,
      issues: [{ check: "no_description", pages: 90, severity: "WARNING" }, { check: "broken_links", pages: 4, severity: "ERROR" }, { check: "x", pages: 1, severity: "ERROR" }],
    }, label);
    expect(box).toEqual({
      says: [{ code: "crawled", a: 240, b: 87 }, { code: "worst", text: "Broken links", a: 4 }, { code: "errors", a: 2 }],
      steps: [{ code: "fix", text: "Broken links", link: "seeProblem", to: { record: "problem", key: "broken_links" } }],
    });
    expectWords("audit", box);
  });

  test("turned away, no score, no problems, not crawled", () => {
    const away = auditSees({ pagesCrawled: 3, onPageScore: null, turnedAway: "BLOCKED", issues: [] }, label);
    expect(away).toEqual({ says: [{ code: "turnedAway", a: 3 }, { code: "noProblems" }], steps: [] });
    expectWords("audit", away);
    expect(auditSees({ pagesCrawled: 3, onPageScore: null, turnedAway: null, issues: [] }, label).says[0]).toEqual({ code: "crawledNoScore", a: 3 });
    expectWords("audit", { says: [{ code: "crawledNoScore", a: 3 }, { code: "notCrawled" }], steps: [] });
    expect(auditSees(null, label).says).toEqual([{ code: "notCrawled" }]);
  });
});

describe("One problem", () => {
  test("the pages it is on, broken links, and the first page to fix", () => {
    const box = problemSees([{ page: "/old/", brokenLinks: [{}, {}] }, { page: "/", brokenLinks: [{}] }], 14, "Broken links");
    expect(box).toEqual({
      says: [{ code: "pages", text: "Broken links", a: 14 }, { code: "brokenLinks", a: 3 }],
      steps: [{ code: "fixFirst", text: "/old/", link: "seePage", to: { record: "auditPage", key: "/old/" } }],
    });
    expectWords("auditProblem", box);
    const insecure = problemSees([{ page: "/a/", brokenLinks: [], insecureLinks: [{}, {}] }], 1, "Secure pages linking to insecure ones");
    expect(insecure.says).toEqual([{ code: "pages", text: "Secure pages linking to insecure ones", a: 1 }, { code: "insecureLinks", a: 2 }]);
    expectWords("auditProblem", insecure);
    const none = problemSees([], null, "Broken links");
    expect(none.says).toEqual([{ code: "none", text: "Broken links" }]);
    expectWords("auditProblem", none);
  });
});

describe("One page's own site audit", () => {
  test("its problems, how many are errors, its score against a typical page's, and the worst to fix first", () => {
    const label = (check: string) => ({ broken_links: "Broken links", frame: "Uses frames" } as Record<string, string>)[check] ?? check;
    const box = auditPageSees({ page: "/hub/seo/", score: 94.65, typical: { score: 98.17 }, problems: [{ check: "frame", severity: "NOTICE" }, { check: "broken_links", severity: "ERROR" }] }, label, "/hub/seo/");
    expect(box).toEqual({
      says: [{ code: "problems", a: 2 }, { code: "errors", a: 1 }, { code: "score", a: 95, b: 98 }],
      steps: [{ code: "fix", text: "Broken links", link: "seeProblem", to: { record: "problem", key: "broken_links" } }],
    });
    expectWords("auditPage", box);
    expectWords("auditPage", auditPageSees({ page: "/a/", score: null, typical: { score: null }, problems: [] }, label, "/a/"));
    const missing = auditPageSees(null, label, "/gone/");
    expect(missing.says).toEqual([{ code: "notReached", text: "/gone/" }]);
    expectWords("auditPage", missing);
  });
});
