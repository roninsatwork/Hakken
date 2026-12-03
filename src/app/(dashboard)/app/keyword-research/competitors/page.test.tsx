import { fireEvent, renderWithProviders as render, screen, within } from "@/src/test/renderWithProviders";
import { beforeEach, describe, expect, it, vi, afterEach } from "vitest";
import { useScreenDay } from "@/src/test/realTime";
import { useMutation, useQuery } from "convex/react";

import { LISTS, LOOKUPS, SETUP, STARTS, answerResearch } from "@/src/test/keywordResearchFixtures";
import CompetitorsPage from "./page";

const nav = vi.hoisted(() => ({ search: "", push: vi.fn(), replace: vi.fn() }));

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
  usePathname: () => "/app/keyword-research/competitors",
  useSearchParams: () => new URLSearchParams(nav.search),
  useRouter: () => ({ replace: nav.replace, push: nav.push, back: vi.fn(), prefetch: vi.fn() }),
  useParams: () => ({}),
}));
vi.mock("next/link", async () => (await import("@/src/test/screenMocks")).nextLink());
vi.mock("@/src/ui/components/layout/Header", () => ({ default: () => null }));
vi.mock("@/src/context/SystemSettingsContext", () => ({ useSystemSettings: () => ({ platformName: "Hakken" }) }));

function open(starts: unknown = STARTS) {
  const mutation = answerResearch({
    "keywordResearch:researchSetup": SETUP,
    "keywordResearch:pastLookups": LOOKUPS,
    "keywordResearch:researchLists": LISTS,
    "keywordResearchCompetitors:competitorStarts": starts,
  });
  render(<CompetitorsPage />);
  return mutation;
}

/** The table's rows, under its heading row. */
const rows = () => within(screen.getByRole("table")).getAllByRole("row").slice(1);

/**
 * Keyword research → Competitors (board Tracked2 of keyword-research-four-pages-plan-2026-12-03.md): each competitor
 * of the website with its content gap, organic keywords and gap traffic, each opening its own page.
 */
describe("Keyword research's Competitors page", () => {
  beforeEach(() => {
    // A fixed day, the one after the fixtures' newest: the screens' calendar periods count from today (AGENTS.md, "A test whose rows carry fixed days runs on a fixed day").
    useScreenDay("2026-10-02");
    vi.mocked(useQuery).mockReset();
    vi.mocked(useMutation).mockReset();
    nav.push.mockClear();
    nav.replace.mockClear();
    nav.search = "";
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("lists the first website's competitors, the biggest gap first, each opening its own page", () => {
    open();

    expect(screen.getByText("keywordResearch.competitors.description acme-agency.test")).toBeInTheDocument();
    expect(rows()[0]).toHaveTextContent("plugandplaydesign.co.uk");
    // Its gap, its organic keywords and the visits its gap brings it. How many of your keywords it ranks above you on is
    // not a column: the positions show it (Anthony, 2026-12-03).
    for (const figure of ["2,310", "4,120", "8,650"]) expect(rows()[0]).toHaveTextContent(figure);
    expect(screen.queryByText("keywordResearch.columns.aboveYou")).not.toBeInTheDocument();
    expect(rows()[1]).toHaveTextContent("pixelfield.co.uk");
    expect(within(rows()[0]).getByRole("link")).toHaveAttribute("href", "/app/keyword-research/competitor/rival_1?site=site_1");

    fireEvent.click(rows()[1]);
    expect(nav.push).toHaveBeenCalledWith("/app/keyword-research/competitor/rival_2?site=site_1");
  });

  it("follows the website in the address, and picks another with its chip", () => {
    nav.search = "site=site_2";
    open();

    expect(screen.getByText("keywordResearch.competitors.description acme-agency.ie")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("keywordResearch.lookUp.yourWebsite"), { target: { value: "site_1" } });
    expect(nav.replace).toHaveBeenCalledWith("/app/keyword-research/competitors?site=site_1");
  });

  it("asks for the website's gap list to be built when it isn't there yet, buying nothing", () => {
    const mutation = open({ preparing: true, rivals: [] });

    expect(mutation("ensureSiteListCopy")).toHaveBeenCalledWith({ siteId: "site_1", list: "gap" });
  });
});
