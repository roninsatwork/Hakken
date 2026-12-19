import { act, fireEvent, renderWithProviders as render, screen, within } from "@/src/test/renderWithProviders";
import { beforeEach, describe, expect, it, vi, afterEach } from "vitest";
import { useScreenDay } from "@/src/test/realTime";
import { useAction, useMutation, useQuery } from "convex/react";

import { LISTS, LOOKUPS, OVERVIEW, RESULTS, SETUP, STARTS, answerResearch } from "@/src/test/keywordResearchFixtures";
import LookupLayout from "../layout";
import LookupResultsPage from "./page";
import ResultPage from "./[position]/page";

const nav = vi.hoisted(() => ({ params: { lookupId: "lookup_1" } as Record<string, string>, push: vi.fn(), replace: vi.fn() }));

vi.mock("convex/react", async () => (await import("@/src/test/screenMocks")).convexReact());
// The shared mock, with the values a wording is given written after its key.
vi.mock("next-intl", async () => {
  const base = (await import("@/src/test/screenMocks")).nextIntl();
  return {
    ...base,
    useTranslations: (namespace: string) => {
      const t = (key: string, values?: Record<string, unknown>) => [`${namespace}.${key}`, ...Object.values(values ?? {})].join(" ");
      // Sites' page kinds are named; the countries fall back to the server's names.
      return Object.assign(t, { rich: t, has: () => namespace === "sites.common.pageTypes" });
    },
  };
});
vi.mock("next/navigation", () => ({
  usePathname: () => "/app/keyword-research/lookup_1/results",
  useSearchParams: () => new URLSearchParams(""),
  useRouter: () => ({ replace: nav.replace, push: nav.push, back: vi.fn(), prefetch: vi.fn() }),
  useParams: () => nav.params,
}));
vi.mock("next/link", async () => (await import("@/src/test/screenMocks")).nextLink());
vi.mock("@/src/ui/components/layout/Header", () => ({ default: () => null }));
vi.mock("@/src/context/SystemSettingsContext", () => ({ useSystemSettings: () => ({ platformName: "Hakken" }) }));

async function open(results: Partial<typeof RESULTS> = {}, overview: Partial<typeof OVERVIEW> = {}, page = <LookupResultsPage />) {
  const mutation = answerResearch({
    "keywordResearch:lookupOverview": { ...OVERVIEW, ...overview },
    "keywordResearch:lookupResults": { ...RESULTS, ...results },
    "keywordResearch:researchSetup": SETUP,
    "keywordResearch:pastLookups": LOOKUPS,
    "keywordResearch:researchLists": LISTS,
    "keywordResearchCompetitors:competitorStarts": STARTS,
  });
  await act(async () => {
    render(<LookupLayout>{page}</LookupLayout>);
  });
  return mutation;
}

/** The results table's rows, under its heading row. */
const resultRows = () => within(screen.getAllByRole("table")[0]).getAllByRole("row").slice(1);
/** The box a label heads. */
const box = (label: string) => screen.getByText(label).closest("[data-part='figure']") as HTMLElement;
/** Ticks a choice off in a tick list, by the list's label and the choice's. */
const untick = (list: string, choice: string) => {
  fireEvent.click(screen.getByRole("button", { name: new RegExp(list) }));
  fireEvent.click(screen.getByRole("checkbox", { name: choice }));
};

/**
 * Google's results (board Results2 of keyword-research-four-pages-plan-2026-12-03.md): in the keyword's header, four
 * boxes, then the top ten, each row opening the result's own page, then where the website and its competitors are.
 */
describe("a lookup's Google's results", () => {
  beforeEach(() => {
    // A fixed day, the one after the fixtures' newest: the screens' calendar periods count from today (AGENTS.md, "A test whose rows carry fixed days runs on a fixed day").
    useScreenDay("2026-10-02");
    vi.mocked(useQuery).mockReset();
    vi.mocked(useMutation).mockReset();
    vi.mocked(useAction).mockReset();
    nav.params = { lookupId: "lookup_1" };
    nav.push.mockClear();
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("wears the keyword's header: the way back to it, the country, its search volume and KD, and the day it was bought", async () => {
    await open();

    expect(screen.getByRole("heading", { level: 1, name: "keywordResearch.results.title" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "web design agency" })).toHaveAttribute("href", "/app/keyword-research/lookup_1");
    expect(screen.getByText("United Kingdom")).toBeInTheDocument();
    expect(screen.getByText("keywordResearch.page.volume 3600").closest("[title]")).toHaveAttribute("title", "keywordResearch.page.volumeHover");
    expect(screen.getByText("keywordResearch.page.kd 64").closest("[title]")).toHaveAttribute("title", "keywordResearch.page.kdHover");
    expect(screen.getByText(/keywordResearch\.page\.checkedOn/)).toBeInTheDocument();
    // In Keyword research's frame, Past lookups lit: the old lookup menu is gone.
    expect(screen.getByRole("link", { name: /keywordResearch\.past\.title/ })).toHaveAttribute("aria-current", "page");
    expect(screen.queryByRole("navigation", { name: "keywordResearch.lookup.menu" })).not.toBeInTheDocument();
  });

  it("puts four one-line boxes first: your position, competitors in the top ten, the highest page rank and the top ten's traffic", async () => {
    await open();

    expect(box("keywordResearch.results.yourPosition")).toHaveTextContent("18");
    expect(box("keywordResearch.results.yourPosition")).toHaveTextContent("keywordResearch.results.positionPage 2");
    // Plug & Play is in the top ten, Lightflows isn't.
    expect(box("keywordResearch.results.competitorsShort")).toHaveTextContent("1");
    expect(box("keywordResearch.results.competitorsShort")).toHaveTextContent("keywordResearch.results.competitorsSome 1 2");
    // Page rank out of 1,000: awwwards.com's strength of 89 out of 100.
    expect(box("keywordResearch.results.highestRankShort")).toHaveTextContent("890");
    expect(box("keywordResearch.results.highestRankShort")).toHaveTextContent("awwwards.com");
    expect(box("keywordResearch.results.topTraffic")).toHaveTextContent("16,700");
  });

  it("lists the top ten in Google's order, a page and five figures a row, Page rank out of 1,000", async () => {
    await open();

    const headings = within(screen.getAllByRole("table")[0]).getAllByRole("columnheader").map((cell) => cell.textContent);
    expect(headings).toEqual([
      "keywordResearch.results.page",
      "keywordResearch.results.position",
      "keywordResearch.results.pageRank",
      "keywordResearch.results.refDomains",
      "keywordResearch.results.traffic",
      "keywordResearch.results.keywords",
    ]);
    const rows = resultRows();
    expect(rows).toHaveLength(3);
    expect(rows[0]).toHaveTextContent("madebyshape.co.uk/");
    expect(rows[0]).toHaveTextContent("720");
    expect(rows[0]).toHaveTextContent("2,100");
    expect(rows[0]).toHaveTextContent("9,400");
    expect(rows[0]).toHaveTextContent("122");
    expect(screen.getByText("keywordResearch.page.costNote 2 30")).toBeInTheDocument();
  });

  it("opens a result's own page from its row", async () => {
    await open();

    const third = within(resultRows()[2]).getByRole("link", { name: "plugandplaydesign.co.uk/" });
    expect(third).toHaveAttribute("href", "/app/keyword-research/lookup_1/results/3");
    // Named by its address, its title on hover only (16 December 2026).
    expect(third).toHaveAttribute("title", "Web Design Agency London | Plug & Play\nplugandplaydesign.co.uk/");
    fireEvent.click(resultRows()[1]);
    expect(nav.push).toHaveBeenCalledWith("/app/keyword-research/lookup_1/results/2");
  });

  it("narrows by who and by classification with tick lists inside the table's box", async () => {
    await open();

    untick("keywordResearch.results.who", "keywordResearch.results.whoOthers");
    expect(resultRows()).toHaveLength(1);
    expect(resultRows()[0]).toHaveTextContent("plugandplaydesign.co.uk");
    fireEvent.keyDown(document, { key: "Escape" });

    untick("keywordResearch.results.classification", "sites.common.pageTypes.HOME");
    expect(screen.getByText("keywordResearch.results.noMatch")).toBeInTheDocument();
  });

  it("says where the website and its competitors are in the top 100", async () => {
    await open();

    const where = screen.getByRole("heading", { name: "keywordResearch.results.whereTitle" }).closest("section") as HTMLElement;
    const rows = within(where).getAllByRole("row").slice(1);
    expect(rows[0]).toHaveTextContent("acme-agency.test");
    expect(rows[0]).toHaveTextContent("keywordResearch.results.you");
    expect(rows[0]).toHaveTextContent("18");
    // Not in the top 100 is a dash, never words (Anthony, 3 December 2026).
    expect(rows[2]).toHaveTextContent("–");
    expect(rows[2]).not.toHaveTextContent("sites.common.notOnPageOne");
  });

  it("buys the top ten's figures once, as it opens", async () => {
    const mutation = await open();

    expect(mutation("openResults")).toHaveBeenCalledTimes(1);
    expect(mutation("openResults")).toHaveBeenCalledWith({ lookupId: "lookup_1" });
  });

  it("waits while the figures are bought, and says why when they could not be", async () => {
    await open({ state: "WAITING" });
    expect(screen.getByText("keywordResearch.results.waiting")).toBeInTheDocument();
  });

  it("says why reading the pages failed", async () => {
    await open({ state: "FAILED", problem: "STOPPED" });
    expect(screen.getByText("keywordResearch.problems.STOPPED")).toBeInTheDocument();
  });

  it("waits for the lookup itself before asking for anything", async () => {
    const mutation = await open({ rows: [], beyond: [] }, { state: "WAITING" as never });

    expect(screen.getByText("keywordResearch.lookup.waitingNotice")).toBeInTheDocument();
    expect(screen.getByText("keywordResearch.results.empty")).toBeInTheDocument();
    expect(() => mutation("openResults")).not.toThrow();
    expect(mutation("openResults")).not.toHaveBeenCalled();
  });

  it("never passes sample figures off as real", async () => {
    await open({ sample: true });
    expect(screen.getByText("keywordResearch.sample")).toBeInTheDocument();
  });

  it("buys nothing for a read-only account, which still reads the results", async () => {
    const mutation = await open({}, { canLookUp: false });

    expect(mutation("openResults")).not.toHaveBeenCalled();
    expect(resultRows()).toHaveLength(3);
  });

  it("says no website was picked, and offers no Who list, for a lookup measured against none", async () => {
    await open({ beyond: [] }, { forWebsite: null as never });

    expect(box("keywordResearch.results.yourPosition")).toHaveTextContent("keywordResearch.keyword.positionNoWebsite");
    expect(screen.queryByRole("button", { name: /keywordResearch\.results\.who/ })).not.toBeInTheDocument();
  });
});

/**
 * A result's own page (board ResultPage): what the lean table leaves out. Reading it buys nothing.
 */
describe("a result's own page", () => {
  beforeEach(() => {
    useScreenDay("2026-10-02");
    vi.mocked(useQuery).mockReset();
    vi.mocked(useMutation).mockReset();
    vi.mocked(useAction).mockReset();
    nav.params = { lookupId: "lookup_1", position: "3" };
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("names the page, where Google showed it and whose it is, with a way back to Google's results", async () => {
    await open({}, {}, <ResultPage />);

    expect(screen.getByRole("heading", { level: 1, name: "plugandplaydesign.co.uk/" })).toBeInTheDocument();
    expect(screen.getByText(/^keywordResearch\.result\.description 3 web design agency \S/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "keywordResearch.results.title" })).toHaveAttribute("href", "/app/keyword-research/lookup_1/results");
    expect(screen.getAllByText("keywordResearch.results.rival").length).toBeGreaterThan(0);
    expect(screen.getByRole("link", { name: "keywordResearch.result.open" })).toHaveAttribute("href", "https://plugandplaydesign.co.uk/");
  });

  it("puts its four figures in one-line boxes, Page rank out of 1,000, then what the table leaves out", async () => {
    await open({}, {}, <ResultPage />);

    expect(box("keywordResearch.results.pageRank")).toHaveTextContent("640");
    expect(box("keywordResearch.results.pageRank")).toHaveTextContent("keywordResearch.result.pageRankDetail");
    expect(box("keywordResearch.result.refDomainsShort")).toHaveTextContent("1,700");
    expect(box("keywordResearch.result.traffic")).toHaveTextContent("2,200");
    expect(box("keywordResearch.result.keywordsShort")).toHaveTextContent("113");
    expect(screen.getByText("Web Design Agency London | Plug & Play")).toBeInTheDocument();
    expect(screen.getAllByText("web design agency").length).toBeGreaterThan(0);
  });

  it("buys nothing", async () => {
    const mutation = await open({}, {}, <ResultPage />);
    expect(() => mutation("openResults")).toThrow();
  });

  it("says when Google's top ten has no page in that place", async () => {
    nav.params = { lookupId: "lookup_1", position: "9" };
    await open({}, {}, <ResultPage />);
    expect(screen.getByText("keywordResearch.result.notFoundTitle")).toBeInTheDocument();
  });
});
