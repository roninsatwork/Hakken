import { renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { isSiteMenuPath, sitePageForPath } from "./sitePages";
import { useRecordBack, useSiteBackHref, useSiteListHref, useSiteRecordHref } from "./siteRecordLinks";

const { address } = vi.hoisted(() => ({ address: { pathname: "/app/sites/site_1/keywords", search: "" } }));

vi.mock("next-intl", async () => (await import("@/src/test/screenMocks")).nextIntl());
vi.mock("next/navigation", async () => ({
  ...(await import("@/src/test/screenMocks")).nextNavigation({ siteId: "site_1" }),
  usePathname: () => address.pathname,
  useSearchParams: () => new URLSearchParams(address.search),
}));
vi.mock("convex/react", () => ({ useQuery: () => undefined }));

const at = (pathname: string, search = "") => {
  address.pathname = pathname;
  address.search = search;
};

/**
 * Every click in Sites opens a screen with a back button (Anthony,
 * 2026-09-24): the link carries where it was clicked from, and Back returns
 * there as it was left — or, for a bookmark, to the page the record belongs to.
 */
describe("record screens and the way back", () => {
  it("files a record's screen under the menu page it belongs to", () => {
    expect(sitePageForPath("/app/sites/site_1/keywords/keyword", "site_1").id).toBe("keywordsAll");
    expect(sitePageForPath("/app/sites/site_1/keywords/pages/page", "site_1").id).toBe("keywordsPages");
    expect(sitePageForPath("/app/sites/site_1/keywords/pages", "site_1").id).toBe("keywordsPages");
    expect(isSiteMenuPath("/app/sites/site_1/keywords/pages", "site_1")).toBe(true);
    expect(isSiteMenuPath("/app/sites/site_1/keywords/pages/page", "site_1")).toBe(false);
  });

  it("links to a record with the dates and the page, filters and table page it was opened from", () => {
    at("/app/sites/site_1/keywords", "period=last3Months&step=month&band=p01_03&p=3");
    const { result } = renderHook(() => useSiteRecordHref("site_1"));
    const href = new URL(result.current({ kind: "keyword", keyword: "carp rods" }), "https://app.test");

    expect(href.pathname).toBe("/app/sites/site_1/keywords/keyword");
    expect(href.searchParams.get("keyword")).toBe("carp rods");
    expect(href.searchParams.get("period")).toBe("last3Months");
    expect(href.searchParams.get("step")).toBe("month");
    // A page's own filters travel only as the way back, never onto the record.
    expect(href.searchParams.get("band")).toBeNull();
    expect(href.searchParams.get("back")).toBe("/app/sites/site_1/keywords?period=last3Months&step=month&band=p01_03&p=3");
  });

  it("links to a list narrowed by its filters, with the way back", () => {
    at("/app/sites/site_1/keywords/bands", "");
    const { result } = renderHook(() => useSiteListHref("site_1"));
    const href = new URL(result.current("keywords", { band: "p04_10" }), "https://app.test");

    expect(href.pathname).toBe("/app/sites/site_1/keywords");
    expect(href.searchParams.get("band")).toBe("p04_10");
    expect(href.searchParams.get("back")).toBe("/app/sites/site_1/keywords/bands");
  });

  it("goes back where the record was opened from, and names the page", () => {
    at("/app/sites/site_1/keywords/keyword", `keyword=korda&back=${encodeURIComponent("/app/sites/site_1/keywords?p=3")}`);
    const { result } = renderHook(() => useRecordBack("keyword"));

    expect(result.current.href).toBe("/app/sites/site_1/keywords?p=3");
    expect(result.current.label).toBe("sites.record.backTo");
  });

  // Google results came off on 30 November 2026 (google-results-removal-2026-11-30.md): its addresses are no menu pages,
  // and a feature's searches, which the Overview opens, goes back there.
  it("a feature's searches goes back to the Overview, and Google results' old addresses are no menu pages", () => {
    for (const segment of ["google/searches", "google/fan-out", "google/moves", "google/above", "google/features", "google/questions"]) {
      expect(isSiteMenuPath(`/app/sites/site_1/${segment}`, "site_1"), segment).toBe(false);
    }
    at("/app/sites/site_1/google/features/feature", "feature=ai_overview_reference&period=last3Months");
    expect(renderHook(() => useSiteBackHref("site_1", "feature")).result.current).toBe("/app/sites/site_1?period=last3Months");
    expect(sitePageForPath("/app/sites/site_1/google/features/feature", "site_1").id).toBe("overview");
  });

  it("goes back to the page a record belongs to when opened from a bookmark, and never off the app", () => {
    at("/app/sites/site_1/keywords/pages/page", "path=%2F&period=last3Months");
    expect(renderHook(() => useSiteBackHref("site_1", "page")).result.current).toBe("/app/sites/site_1/keywords/pages?period=last3Months");

    for (const outside of ["https://elsewhere.test/", "//elsewhere.test/app/sites/x", "/admin/settings"]) {
      at("/app/sites/site_1/keywords/keyword", `keyword=korda&back=${encodeURIComponent(outside)}`);
      expect(renderHook(() => useSiteBackHref("site_1", "keyword")).result.current).toBe("/app/sites/site_1/keywords");
    }
  });
});
