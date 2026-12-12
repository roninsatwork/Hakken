import { act, cleanup, renderWithProviders as render, screen } from "@/src/test/renderWithProviders";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useScreenDay } from "@/src/test/realTime";
import { useAction, useMutation, useQuery } from "convex/react";

import { expectApprovedLook } from "@/src/test/lookOutline";
import { ANSWERS, CONSOLE_SERIES, CONSOLE_STATUS, GAP, IDEAS, LIST, LISTS, LOOKUPS, OVERVIEW, RESULTS, SETUP, STARTS, answerResearch } from "@/src/test/keywordResearchFixtures";
import KeywordResearchPage from "./page";
import LookupLayout from "./[lookupId]/layout";
import KeywordPage from "./[lookupId]/page";
import LookupResultsPage from "./[lookupId]/results/page";
import ResultPage from "./[lookupId]/results/[position]/page";
import ResearchListPage from "./lists/[listId]/page";
import LookupIdeasPage from "./[lookupId]/ideas/page";
import LookupAnswersPage from "./[lookupId]/ai/page";
import AnswerPage from "./[lookupId]/ai/[engine]/page";
import CompetitorStartPage from "./competitor/[rivalSiteId]/page";
import PastLookupsPage from "./past/page";
import CompetitorsPage from "./competitors/page";
import ResearchListsPage from "./lists/page";

/**
 * Keyword research holds to the looks Anthony approved (design-drift-plan D4): each screen, rendered with sample rows
 * in English, reads as the outline saved beside its board. Every page keeps a board of "Keyword research, four pages
 * three ways", 2026-12-03 (docs/plans/active/keyword-research-four-pages-plan-2026-12-03.md,
 * docs/plans/assets/keyword-research-four-pages/look/): the four pages in the menu, a keyword's own page, and Google's
 * results, a page for each kind of idea and What the AI says with their click-throughs, built from the options chosen
 * on 3 December 2026 ("just build it").
 */

const nav = vi.hoisted(() => ({ pathname: "/app/keyword-research", params: {} as Record<string, string>, search: "" }));

vi.mock("convex/react", async () => (await import("@/src/test/screenMocks")).convexReact());
vi.mock("next/navigation", () => ({
  usePathname: () => nav.pathname,
  useSearchParams: () => new URLSearchParams(nav.search),
  useRouter: () => ({ replace: vi.fn(), push: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
  useParams: () => nav.params,
}));
vi.mock("next/link", async () => (await import("@/src/test/screenMocks")).nextLink());
vi.mock("@/src/ui/components/layout/Header", () => ({ default: () => null }));
vi.mock("@/src/context/SystemSettingsContext", () => ({ useSystemSettings: () => ({ platformName: "Hakken" }) }));

const FOUR_PAGES = "keyword-research-four-pages";

function answer() {
  answerResearch(
    {
      "keywordResearch:researchSetup": SETUP,
      "keywordResearch:pastLookups": LOOKUPS,
      "keywordResearch:researchLists": LISTS,
      "keywordResearch:lookupOverview": OVERVIEW,
      "keywordResearch:lookupResults": RESULTS,
      "keywordResearch:researchList": LIST,
      "searchConsoleConnect:searchConsoleStatus": CONSOLE_STATUS,
      "keywordResearchIdeas:lookupIdeas": IDEAS,
      "keywordResearchAnswers:lookupAnswers": ANSWERS,
      "keywordResearchCompetitors:competitorStarts": STARTS,
      "keywordResearchCompetitors:competitorGap": GAP,
    },
    { "searchConsoleLists:searchConsoleKeySeries": CONSOLE_SERIES },
  );
}

function at(pathname: string, params: Record<string, string> = {}, search = "") {
  nav.pathname = pathname;
  nav.params = params;
  nav.search = search;
}

beforeEach(() => {
  // A fixed day, the one after the fixtures' newest: the screens' calendar periods count from today (AGENTS.md, "A test whose rows carry fixed days runs on a fixed day").
  useScreenDay("2026-10-02");
  vi.mocked(useQuery).mockReset();
  vi.mocked(useMutation).mockReset();
  vi.mocked(useAction).mockReset();
  window.localStorage.clear();
  answer();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("Keyword research's approved looks", () => {
  it("LookUp2", async () => {
    at("/app/keyword-research");
    const { container } = render(<KeywordResearchPage />);
    await screen.findByText("brand identity prism");
    await expectApprovedLook(container, FOUR_PAGES, "LookUp2", "Visibility → Keyword research → Look up");
  });

  it("Past2", async () => {
    at("/app/keyword-research/past");
    const { container } = render(<PastLookupsPage />);
    await screen.findByText("website redesign cost");
    await expectApprovedLook(container, FOUR_PAGES, "Past2", "Visibility → Keyword research → Past lookups");
  });

  it("Tracked2", async () => {
    at("/app/keyword-research/competitors");
    const { container } = render(<CompetitorsPage />);
    await screen.findByText("pixelfield.co.uk");
    await expectApprovedLook(container, FOUR_PAGES, "Tracked2", "Visibility → Keyword research → Competitors");
  });

  it("Lists2", async () => {
    at("/app/keyword-research/lists");
    const { container } = render(<ResearchListsPage />);
    await screen.findByText("AI services");
    await expectApprovedLook(container, FOUR_PAGES, "Lists2", "Visibility → Keyword research → Research lists");
  });

  it("Keyword", async () => {
    at("/app/keyword-research/lookup_1", { lookupId: "lookup_1" });
    let container!: HTMLElement;
    await act(async () => {
      ({ container } = render(<LookupLayout><KeywordPage /></LookupLayout>));
    });
    await screen.findByText("Google's top five");
    await expectApprovedLook(container, FOUR_PAGES, "Keyword", "Visibility → Keyword research → a keyword's own page");
  });

  it("Results2", async () => {
    at("/app/keyword-research/lookup_1/results", { lookupId: "lookup_1" });
    let container!: HTMLElement;
    await act(async () => {
      ({ container } = render(<LookupLayout><LookupResultsPage /></LookupLayout>));
    });
    await screen.findByText("madebyshape.co.uk/");
    await expectApprovedLook(container, FOUR_PAGES, "Results2", "Visibility → Keyword research → a keyword's Google's results");
  });

  it("ResultPage", async () => {
    at("/app/keyword-research/lookup_1/results/3", { lookupId: "lookup_1", position: "3" });
    let container!: HTMLElement;
    await act(async () => {
      ({ container } = render(<LookupLayout><ResultPage /></LookupLayout>));
    });
    await screen.findByText("Web Design Agency London | Plug & Play");
    await expectApprovedLook(container, FOUR_PAGES, "ResultPage", "Visibility → Keyword research → a result's own page");
  });

  it("Ideas2", async () => {
    at("/app/keyword-research/lookup_1/ideas", { lookupId: "lookup_1" }, "kind=terms");
    let container!: HTMLElement;
    await act(async () => {
      ({ container } = render(<LookupLayout><LookupIdeasPage /></LookupLayout>));
    });
    await screen.findAllByText("web design agency near me");
    await expectApprovedLook(container, FOUR_PAGES, "Ideas2", "Visibility → Keyword research → a keyword's Matching terms");
  });

  it("Ai1", async () => {
    at("/app/keyword-research/lookup_1/ai", { lookupId: "lookup_1" });
    let container!: HTMLElement;
    await act(async () => {
      ({ container } = render(<LookupLayout><LookupAnswersPage /></LookupLayout>));
    });
    await screen.findByText("“Which web design agency should I use in the UK?”");
    await expectApprovedLook(container, FOUR_PAGES, "Ai1", "Visibility → Keyword research → a keyword's What the AI says");
  });

  it("AiAnswer", async () => {
    at(`/app/keyword-research/lookup_1/ai/${ANSWERS.engines[1].engine}`, { lookupId: "lookup_1", engine: ANSWERS.engines[1].engine });
    let container!: HTMLElement;
    await act(async () => {
      ({ container } = render(<LookupLayout><AnswerPage /></LookupLayout>));
    });
    await screen.findByText(/Some agencies to consider/);
    await expectApprovedLook(container, FOUR_PAGES, "AiAnswer", "Visibility → Keyword research → an AI platform's answer");
  });

  it("TrackedSite", async () => {
    at("/app/keyword-research/competitor/rival_1", { rivalSiteId: "rival_1" }, "site=site_1");
    const { container } = render(<CompetitorStartPage />);
    await screen.findByText("how much does a website cost uk");
    await expectApprovedLook(container, FOUR_PAGES, "TrackedSite", "Visibility → Keyword research → a competitor");
  });

  it("List", async () => {
    at("/app/keyword-research/lists/list_1", { listId: "list_1" });
    const { container } = render(<ResearchListPage />);
    await screen.findByText("web design agency near me");
    // No advice on the page, in English as a reader sees it (AGENTS.md, "Advice only through the eye").
    expect(container).not.toHaveTextContent(/Worth it|Worth a new page|Improve your page/);
    await expectApprovedLook(container, FOUR_PAGES, "List", "Visibility → Keyword research → a research list");
  });
});
