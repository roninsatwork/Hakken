import { screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useMutation, useQuery } from "convex/react";

import { renderWithProviders } from "@/src/test/renderWithProviders";
import { answerQueries } from "@/src/test/siteViewFixtures";
import { monthlyCollectionInterval } from "@/convex/utils/collectionDay";
import SiteSourcePage from "./page";

const { nav, notFound } = vi.hoisted(() => ({
  nav: { params: { id: "company_1", companyWebsiteId: "companyWebsite_1", source: "rankings" } as Record<string, string> },
  notFound: vi.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
}));

vi.mock("convex/react", async () => (await import("@/src/test/screenMocks")).convexReact());
vi.mock("next-intl", async () => (await import("@/src/test/screenMocks")).nextIntl());
vi.mock("next/link", async () => (await import("@/src/test/screenMocks")).nextLink());
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => "/",
  useSearchParams: () => new URLSearchParams(),
  useParams: () => nav.params,
  notFound,
}));

/**
 * One source of a website's data, opened from its row on the website's
 * Schedules: what the lean table leaves off, its description and its cost,
 * with the rest of its row (monthly-collection-plan-2026-11-30.md).
 */

const owned = {
  companyId: "company_1",
  websiteId: "website_9",
  companyName: "Ronins Agency",
  host: "ronins.co.uk",
  owned: true,
  companyOn: true,
  companyIntervalStr: monthlyCollectionInterval(2),
  rankings: {
    on: true,
    collecting: true,
    ownIntervalStr: null,
    intervalStr: monthlyCollectionInterval(2),
    nextRunAt: Date.parse("2026-12-02T00:00:00Z"),
    lastCollectedAt: Date.parse("2026-11-27T20:39:00Z"),
    pairedWith: null,
  },
  sources: [{
    source: "SEARCH_CONSOLE", state: "CONNECTED", on: true, scheduled: true,
    intervalStr: JSON.stringify({ version: 2, kind: "recurring", cadence: "daily", timeLocal: "04:00", timezone: "Europe/London" }),
    nextRunAt: Date.parse("2026-12-01T04:00:00Z"), lastCollectedAt: Date.parse("2026-11-30T04:00:00Z"),
  }],
};

const t = (key: string) => `admin.siteView.schedulesPage.sources.${key}`;

describe("a source's own page", () => {
  beforeEach(() => {
    notFound.mockClear();
    nav.params = { id: "company_1", companyWebsiteId: "companyWebsite_1", source: "rankings" };
    vi.mocked(useQuery).mockImplementation(answerQueries({ "websiteSources:getWebsiteSources": owned }));
    vi.mocked(useMutation).mockImplementation((() => vi.fn()) as never);
  });

  it("names the source, says what it gives and what it costs, and keeps its switch", async () => {
    renderWithProviders(<SiteSourcePage />);

    expect(await screen.findByRole("heading", { name: t("names.RANKINGS") })).toBeInTheDocument();
    expect(screen.getByText(t("back")).closest("a")).toHaveAttribute("href", "/admin/companies/company_1/websites/site/companyWebsite_1/schedules");
    expect(screen.getByText(t("gives.RANKINGS"))).toBeInTheDocument();
    expect(screen.getByText(t("monthlyOnDay"))).toBeInTheDocument();
    expect(screen.getByText(t("cost.paid"))).toBeInTheDocument();
    expect(screen.getByText(t("costPaid"))).toBeInTheDocument();
    expect(screen.getByText(t("columns.lastFull"))).toBeInTheDocument();
    expect(screen.getByRole("switch")).toHaveAttribute("aria-checked", "true");
  });

  it("shows a free source the same way, and refuses one the website doesn't have", async () => {
    nav.params = { ...nav.params, source: "search-console" };
    renderWithProviders(<SiteSourcePage />);
    expect(await screen.findByRole("heading", { name: t("names.SEARCH_CONSOLE") })).toBeInTheDocument();
    expect(screen.getByText(t("costFree"))).toBeInTheDocument();

    // A competitor has no Search Console of its own.
    vi.mocked(useQuery).mockImplementation(answerQueries({ "websiteSources:getWebsiteSources": { ...owned, owned: false, sources: [] } }));
    expect(() => renderWithProviders(<SiteSourcePage />)).toThrow("NEXT_NOT_FOUND");
    expect(notFound).toHaveBeenCalled();
  });
});
