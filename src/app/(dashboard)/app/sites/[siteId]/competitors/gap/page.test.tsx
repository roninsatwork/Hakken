import { fireEvent, renderWithProviders as render, screen, within } from "@/src/test/renderWithProviders";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useQuery } from "convex/react";

import { answerQueries } from "@/src/test/siteViewFixtures";
import SiteContentGapPage from "./page";

const nav = vi.hoisted(() => ({ pathname: "/app/sites/site_1/competitors/gap", search: "", replace: vi.fn() }));

vi.mock("convex/react", async () => (await import("@/src/test/screenMocks")).convexReact());
// The shared mock, with the values a wording is given written after its key.
vi.mock("next-intl", async () => {
  const base = (await import("@/src/test/screenMocks")).nextIntl();
  return {
    ...base,
    useTranslations: (namespace: string) => {
      const t = (key: string, values?: Record<string, unknown>) => [`${namespace}.${key}`, ...Object.values(values ?? {})].join(" ");
      return Object.assign(t, { rich: t, has: () => false });
    },
  };
});
vi.mock("next/navigation", () => ({
  usePathname: () => nav.pathname,
  useSearchParams: () => new URLSearchParams(nav.search),
  useRouter: () => ({ replace: nav.replace, push: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
  useParams: () => ({ siteId: "site_1" }),
}));
vi.mock("next/link", async () => (await import("@/src/test/screenMocks")).nextLink());

const SITE = {
  host: "ronins.co.uk",
  siteId: "site_1",
  holds: [],
  checkDays: ["2026-09-29"],
  counts: {},
  rivals: [
    { siteId: "hold_chilli", host: "chilliapple.co.uk", relationship: "TRACKED", ofHost: "ronins.co.uk" },
    { siteId: "hold_pixel", host: "pixelfield.co.uk", relationship: "TRACKED", ofHost: "ronins.co.uk" },
  ],
};

/** ronins.co.uk's first two gaps, as dev held them on 2026-09-30. */
const GAP = {
  rows: [
    {
      keyword: "single page app", volume: 165000, intent: "RESEARCHING", difficulty: 32, rivalsRanking: 2, day: "2026-09-29",
      rivals: [
        { websiteId: "web_chilli", host: "chilliapple.co.uk", position: 22, traffic: 0.741 },
        { websiteId: "web_pixel", host: "pixelfield.co.uk", position: 27, traffic: 0.502 },
      ],
    },
    {
      keyword: "mvp meaning", volume: 14800, intent: "RESEARCHING", difficulty: null, rivalsRanking: 1, day: "2026-09-29",
      rivals: [{ websiteId: "web_pixel", host: "pixelfield.co.uk", position: 35, traffic: 9.66 }],
    },
  ],
  total: 2, page: 1, pages: 1, size: 25, cut: null, preparing: false,
  competitors: [
    { siteId: "hold_chilli", websiteId: "web_chilli", host: "chilliapple.co.uk" },
    { siteId: "hold_pixel", websiteId: "web_pixel", host: "pixelfield.co.uk" },
  ],
};

function openAt(search: string) {
  nav.search = search;
  nav.replace.mockClear();
  vi.mocked(useQuery).mockImplementation(answerQueries({ "sites:getMySite": SITE, "siteCompetitors:listContentGap": GAP }));
}

/** The body row for a search. */
const rowOf = (keyword: string) => screen.getByRole("link", { name: keyword }).closest("tr") as HTMLElement;

/**
 * Content gap's lean table (Anthony, 17 December 2026: "build lean tables and this is our standard going forward"; the
 * Seven tables made lean canvas): the keyword and four more, one line a row, under its numbered bar. Each tracked
 * website's own position and traffic is on the keyword's page, which the row opens.
 */
describe("Content gap", () => {
  beforeEach(() => {
    vi.mocked(useQuery).mockReset();
    window.localStorage.clear();
  });

  it("is lean: the keyword, Volume, KD, Websites and Best position, and no competitor's pair of columns", () => {
    openAt("");
    render(<SiteContentGapPage />);

    expect(screen.getAllByRole("columnheader").map((cell) => cell.textContent)).toEqual([
      "sites.gap.columns.keyword", "sites.gap.columns.volume", "sites.gap.columns.kd",
      "sites.gap.columns.websites", "sites.gap.columns.best",
    ]);
    expect(screen.queryByText("chilliapple.co.uk")).not.toBeInTheDocument();
    // No paid search and nothing about the results page (Anthony, 2026-09-30: "remove it please").
    expect(screen.queryByText(/paid|cpc|features/i)).not.toBeInTheDocument();
    // Its title is its numbered bar.
    expect(screen.getByRole("heading", { name: "sites.gap.tableTitle" }).closest('[data-part="section-bar"]')).not.toBeNull();
  });

  it("counts the tracked websites ranking of all tracked, and the best place any of them holds", () => {
    openAt("");
    render(<SiteContentGapPage />);

    // chilliapple 22 and pixelfield 27: both of two, the best 22.
    const cells = within(rowOf("single page app")).getAllByRole("cell").map((cell) => cell.textContent);
    expect(cells.slice(1, 5)).toEqual(["165,000", "32", "sites.gap.websitesOf 2 2", "22"]);

    // Only pixelfield, at 35; a difficulty not known yet is a dash, not a nought.
    const mvp = within(rowOf("mvp meaning")).getAllByRole("cell").map((cell) => cell.textContent);
    expect(mvp.slice(1, 5)).toEqual(["14,800", "–", "sites.gap.websitesOf 1 2", "35"]);
  });

  it("fits the page: no sideways scroll and no keyword held in place", () => {
    openAt("");
    render(<SiteContentGapPage />);

    expect(screen.getByRole("columnheader", { name: "sites.gap.columns.keyword" }).className).not.toContain("sticky");
    // The table's own width, no longer the 1,100 pixels its competitors' columns needed.
    expect(screen.getByRole("table").className).not.toContain("min-w-[1100px]");
  });

  it("sorts by Websites and Best position over the whole list, on the server", () => {
    openAt("");
    render(<SiteContentGapPage />);

    fireEvent.click(screen.getByRole("button", { name: "sites.gap.columns.best" }));
    const address = new URLSearchParams(String(nav.replace.mock.calls.at(-1)?.[0] ?? "").split("?")[1] ?? "");
    expect(address.get("sort")).toBe("best");

    vi.mocked(useQuery).mockClear();
    openAt("?sort=websites");
    render(<SiteContentGapPage />);
    const asked = vi.mocked(useQuery).mock.calls.map(([, args]) => args).filter((args): args is Record<string, unknown> => typeof args === "object" && args !== null && "sort" in args);
    expect(asked.at(-1)).toMatchObject({ sort: "websites", direction: "desc" });
  });

  it("on a competitor, says Content gap is for the company's own websites and leads to the one it is measured against (2026-10-06)", () => {
    nav.search = "";
    vi.mocked(useQuery).mockImplementation(answerQueries({
      "sites:getMySite": { ...SITE, host: "pixelfield.co.uk", siteId: "hold_pixel", relationship: "TRACKED", ofSiteId: "site_1", ofHost: "ronins.co.uk" },
      "siteCompetitors:listContentGap": { ...GAP, rows: [], total: 0, competitors: [] },
    }));
    render(<SiteContentGapPage />);

    expect(screen.getByText("sites.gap.notices.competitor")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /sites\.gap\.notices\.competitorLink/ })).toHaveAttribute("href", "/app/sites/site_1/competitors/gap");
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });
});
