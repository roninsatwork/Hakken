import { describe, expect, it } from "vitest";
import { MONTHLY_CHART_SEGMENTS, offersStep, showsDates } from "./sitePages";

const at = (rest: string) => `/app/sites/site_1${rest ? `/${rest}` : ""}`;

/**
 * Rankings and backlinks are collected once a month (docs/plans/active/monthly-collection-plan-2026-11-30.md, part 2).
 * A screen whose charts always show the last 12 months keeps its dates, for its figures and its table, but has no
 * Daily, Weekly and Monthly menu, which would change nothing on it. Anthony picks those screens one at a time.
 */
describe("the Daily, Weekly and Monthly menu", () => {
  // Backlinks' Summary, which was one of them, came off with the Backlinks trim (backlinks-trim-2026-11-30.md).
  it("isn't offered on Keywords, Position bands or New and lost, which still show their dates", () => {
    for (const rest of ["keywords", "keywords/bands", "keywords/new-lost"]) {
      expect(showsDates(at(rest), "site_1")).toBe(true);
      expect(offersStep(at(rest), "site_1")).toBe(false);
    }
  });

  it("stays on every other dated screen, and on no screen without dates", () => {
    expect(offersStep(at(""), "site_1")).toBe(true);
    expect(offersStep(at("keywords/pages/page"), "site_1")).toBe(true);
    expect(offersStep(at("backlinks/domains"), "site_1")).toBe(showsDates(at("backlinks/domains"), "site_1"));
    expect([...MONTHLY_CHART_SEGMENTS].sort()).toEqual(["keywords", "keywords/bands", "keywords/new-lost"]);
  });

  // Its table always shows the newest check and its chart the last 12 months, so nothing on it follows the dates.
  it("leaves Pages without any Dates menu", () => {
    expect(showsDates(at("keywords/pages"), "site_1")).toBe(false);
    expect(offersStep(at("keywords/pages"), "site_1")).toBe(false);
  });
});
