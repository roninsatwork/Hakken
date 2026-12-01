import { fireEvent, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { renderWithProviders } from "@/src/test/renderWithProviders";
import { SiteMenu, type MenuCounts } from "./SiteMenu";

const { pathname, search } = vi.hoisted(() => ({ pathname: { current: "/app/sites/site_1/keywords" }, search: { current: "" } }));

vi.mock("next-intl", async () => (await import("@/src/test/screenMocks")).nextIntl());
vi.mock("next/link", async () => (await import("@/src/test/screenMocks")).nextLink());
vi.mock("next/navigation", async () => ({
  ...(await import("@/src/test/screenMocks")).nextNavigation({ siteId: "site_1" }),
  usePathname: () => pathname.current,
  useSearchParams: () => new URLSearchParams(search.current),
}));

const counts: MenuCounts = {
  keywords: 2545, pages: 529, top3: 18, referringDomains: 505, brokenBacklinks: 2, aiNamed: 1, aiAsked: 4,
  suggestions: 0, citedPages: 1,
};

const menu = () => screen.getByRole("navigation", { name: "sites.menu.label" });
const group = (name: string) => screen.getByRole("button", { name: `sites.menu.groups.${name}` });
const page = (id: string) => screen.queryByRole("link", { name: new RegExp(`sites\\.menu\\.pages\\.${id}`) });

/**
 * The side menu's groups fold away (Anthony, 2026-09-24: "too many options on
 * the screen"): only Site, and the group of the page being read, start open.
 */
describe("the Sites side menu", () => {
  it("opens Site and the group of the page being read, and nothing else", () => {
    pathname.current = "/app/sites/site_1/keywords";
    renderWithProviders(<SiteMenu siteId="site_1" counts={counts} />);

    expect(menu()).toBeInTheDocument();
    expect(group("site")).toHaveAttribute("aria-expanded", "true");
    expect(group("keywords")).toHaveAttribute("aria-expanded", "true");
    expect(group("local")).toHaveAttribute("aria-expanded", "false");
    expect(page("overview")).toBeInTheDocument();
    expect(page("keywordsAll")).toHaveAttribute("aria-current", "page");
    expect(page("aiMentions")).not.toBeInTheDocument();
  });

  // Your assets and Your pages came off on 30 November 2026 (your-assets-and-pages-removal-2026-11-30.md): Site is
  // Overview, then Site audit.
  it("lists Site audit right after Overview, with no Your assets or Your pages", () => {
    pathname.current = "/app/sites/site_1/keywords";
    renderWithProviders(<SiteMenu siteId="site_1" counts={counts} />);

    const site = screen.getAllByRole("link").map((link) => link.textContent ?? "").filter((label) => /overview|siteAudit/.test(label));
    expect(site[0]).toMatch(/overview/);
    expect(site[1]).toMatch(/siteAudit/);
    for (const id of ["assets", "yourPages"]) expect(page(id)).not.toBeInTheDocument();
  });

  it("opens and closes a group when its heading is pressed", () => {
    renderWithProviders(<SiteMenu siteId="site_1" counts={counts} />);

    fireEvent.click(group("reviews"));
    expect(page("reviewsYours")).toBeInTheDocument();
    fireEvent.click(group("reviews"));
    expect(page("reviewsYours")).not.toBeInTheDocument();
    fireEvent.click(group("site"));
    expect(page("overview")).not.toBeInTheDocument();
  });

  it("keeps lit the page a record's screen was opened from", () => {
    pathname.current = "/app/sites/site_1/keywords/keyword";
    search.current = `keyword=korda&back=${encodeURIComponent("/app/sites/site_1/keywords/new-lost?direction=UP")}`;
    renderWithProviders(<SiteMenu siteId="site_1" counts={counts} />);

    expect(page("keywordsNewLost")).toHaveAttribute("aria-current", "page");
    expect(group("keywords")).toHaveAttribute("aria-expanded", "true");
    search.current = "";
  });

  it("lights the page a record belongs to when it was opened from a bookmark", () => {
    pathname.current = "/app/sites/site_1/keywords/pages/page";
    search.current = "path=%2F";
    renderWithProviders(<SiteMenu siteId="site_1" counts={counts} />);

    expect(page("keywordsPages")).toHaveAttribute("aria-current", "page");
    search.current = "";
  });

  // Anthony, 2026-09-25, of a "Not set up" pill on a group: "not on a menu never".
  it("puts no marks on the menu, whatever is set up", () => {
    pathname.current = "/app/sites/site_1/keywords";
    renderWithProviders(<SiteMenu siteId="site_1" counts={counts} />);

    expect(menu()).not.toHaveTextContent("sites.menu.notSetUp");
    expect(group("local")).toBeInTheDocument();
  });

  // Google results came off on 30 November 2026, all six pages (google-results-removal-2026-11-30.md; Anthony: "Delete
  // the whole section. We don't need it"): Organic search is followed by Local.
  it("no longer has a Google results group: Organic search is followed by Local", () => {
    renderWithProviders(<SiteMenu siteId="site_1" counts={counts} />);

    expect(screen.queryByRole("button", { name: /sites\.menu\.groups\.google\b/ })).not.toBeInTheDocument();
    for (const id of ["googleSearches", "googleTrackedFanOut", "googleMoves", "googleAbove", "googleFeatures", "googleQuestions"]) expect(page(id)).not.toBeInTheDocument();
    const groups = screen.getAllByRole("button").map((button) => button.textContent ?? "").filter((label) => /sites\.menu\.groups\./.test(label));
    expect(groups.slice(0, 3)).toEqual(["sites.menu.groups.site", "sites.menu.groups.keywords", "sites.menu.groups.local"]);
  });

  it("shows every match while a page is being looked for, open or not", () => {
    renderWithProviders(<SiteMenu siteId="site_1" counts={counts} />);

    fireEvent.change(screen.getByLabelText("sites.menu.jumpLabel"), { target: { value: "sites.menu.pages.reviewsYours" } });
    expect(page("reviewsYours")).toBeInTheDocument();
  });

  // Mentions and Share of voice moved to Generative Search (generative-search-mentions-plan-2026-11-24.md, G5;
  // generative-search-share-of-voice-plan-2026-11-24.md, S1), and Full answers came off on 30 November 2026
  // (full-answers-removal-plan-2026-11-25.md): Visibility's menu has no AI answers group any more.
  it("no longer has an AI answers group, its pages in Generative Search now", () => {
    renderWithProviders(<SiteMenu siteId="site_1" counts={counts} />);

    expect(screen.queryByRole("button", { name: /sites\.menu\.groups\.ai\b/ })).not.toBeInTheDocument();
    for (const id of ["aiAnswers", "aiMentions", "aiShareOfVoice"]) expect(page(id)).not.toBeInTheDocument();
  });
});
