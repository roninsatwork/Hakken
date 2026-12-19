import { act, fireEvent, renderWithProviders as render, screen, within } from "@/src/test/renderWithProviders";
import { beforeEach, describe, expect, it, vi, afterEach } from "vitest";
import { useScreenDay } from "@/src/test/realTime";
import { useAction, useMutation, useQuery } from "convex/react";

import { LISTS, LOOKUPS, OVERVIEW, SETUP, STARTS, answerResearch } from "@/src/test/keywordResearchFixtures";
import LookupLayout from "./layout";
import KeywordPage from "./page";

const nav = vi.hoisted(() => ({ pathname: "/app/keyword-research/lookup_1", push: vi.fn(), replace: vi.fn() }));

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
  useSearchParams: () => new URLSearchParams(""),
  useRouter: () => ({ replace: nav.replace, push: nav.push, back: vi.fn(), prefetch: vi.fn() }),
  useParams: () => ({ lookupId: "lookup_1" }),
}));
vi.mock("next/link", async () => (await import("@/src/test/screenMocks")).nextLink());
vi.mock("@/src/ui/components/layout/Header", () => ({ default: () => null }));
vi.mock("@/src/context/SystemSettingsContext", () => ({ useSystemSettings: () => ({ platformName: "Hakken" }) }));

type Overview = typeof OVERVIEW;

async function open(overview: Partial<Overview> | null = {}) {
  const mutation = answerResearch({
    "keywordResearch:lookupOverview": overview === null ? null : { ...OVERVIEW, ...overview },
    "keywordResearch:researchSetup": SETUP,
    "keywordResearch:pastLookups": LOOKUPS,
    "keywordResearch:researchLists": LISTS,
    "keywordResearchCompetitors:competitorStarts": STARTS,
  });
  await act(async () => {
    render(<LookupLayout><KeywordPage /></LookupLayout>);
  });
  return mutation;
}

/** The card a title heads. */
const card = (title: string) => screen.getByRole("heading", { name: title }).closest("section") as HTMLElement;
/** The box a label heads. */
const box = (label: string) => screen.getByText(label).closest("[data-part='figure']") as HTMLElement;

/**
 * A keyword's own page (board "Keyword" of keyword-research-four-pages-plan-2026-12-03.md, Option 2 of Past
 * lookups): in Keyword research's frame with Past lookups lit, four boxes, Add to a list, the search volume of its
 * last 12 months and Google's top five, then links to the keyword's pages still to be redrawn.
 */
describe("a keyword's own page", () => {
  beforeEach(() => {
    // A fixed day, the one after the fixtures' newest: the screens' calendar periods count from today (AGENTS.md, "A test whose rows carry fixed days runs on a fixed day").
    useScreenDay("2026-10-02");
    vi.mocked(useQuery).mockReset();
    vi.mocked(useMutation).mockReset();
    vi.mocked(useAction).mockReset();
    nav.push.mockClear();
    nav.pathname = "/app/keyword-research/lookup_1";
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("sits in Keyword research's frame, Past lookups lit, with the keyword's own header and no cost", async () => {
    await open();

    expect(screen.getByRole("heading", { level: 1, name: "web design agency" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "keywordResearch.lookup.back" })).toHaveAttribute("href", "/app/keyword-research/past");
    expect(screen.getByText("United Kingdom")).toBeInTheDocument();
    expect(screen.getByText(/^keywordResearch\.keyword\.lookedUpOn /)).toBeInTheDocument();
    // Never money on the page (Anthony, 2026-11-03, on every guessed money figure: "Yes, all of it").
    expect(screen.queryByText(/\$/)).not.toBeInTheDocument();

    const menu = screen.getByRole("navigation", { name: "keywordResearch.title" });
    expect(within(menu).getByRole("link", { name: /keywordResearch\.past\.title/ })).toHaveAttribute("aria-current", "page");
    // The old lookup menu ("This keyword", "Ideas") is gone from this page.
    expect(screen.queryByRole("navigation", { name: "keywordResearch.lookup.menu" })).not.toBeInTheDocument();
  });

  it("draws the four boxes: search volume, keyword difficulty, search intent and the website's position", async () => {
    await open();

    expect(within(box("keywordResearch.keyword.volume")).getByText("3,600")).toBeInTheDocument();
    expect(within(box("keywordResearch.keyword.volume")).getByText(/^keywordResearch\.keyword\.volumeDetail/)).toBeInTheDocument();
    expect(within(box("keywordResearch.keyword.kdShort")).getByText("64")).toBeInTheDocument();
    expect(within(box("keywordResearch.keyword.kdShort")).getByText(/^keywordResearch\.difficulty\.hard/)).toBeInTheDocument();
    expect(within(box("keywordResearch.keyword.intent")).getByText("keywordResearch.intents.commercial")).toBeInTheDocument();
    expect(within(box("keywordResearch.keyword.intent")).getByText(/^sites\.keywordRecord\.about\.searchIntents\.commercial/)).toBeInTheDocument();
    const position = box("keywordResearch.keyword.position");
    expect(within(position).getByText("18")).toBeInTheDocument();
    expect(within(position).getByText(/^keywordResearch\.keyword\.positionDetail acme-agency\.test /)).toBeInTheDocument();
  });

  it("says where the website wasn't, or that no website was picked", async () => {
    await open({ forWebsite: { ...OVERVIEW.forWebsite, position: null as never, notInTop100: true } });
    expect(within(box("keywordResearch.keyword.position")).getByText(/^keywordResearch\.keyword\.positionNotInTop100/)).toBeInTheDocument();
  });

  it("says when no website was picked for the lookup", async () => {
    await open({ forWebsite: null as never });
    expect(within(box("keywordResearch.keyword.position")).getByText(/^keywordResearch\.keyword\.positionNoWebsite/)).toBeInTheDocument();
  });

  it("draws the search volume of the newest 12 months and Google's top five", async () => {
    await open();

    expect(card("keywordResearch.keyword.monthsTitle")).toBeInTheDocument();
    expect(screen.getByText(/^keywordResearch\.keyword\.monthsHint /)).toBeInTheDocument();

    const top = card("keywordResearch.keyword.topFive");
    expect(within(top).getAllByRole("row").slice(1)).toHaveLength(5);
    // Each result by its address, opening its own screen, its title on hover (16 December 2026, as every screen names a page).
    const first = within(top).getByRole("link", { name: /madebyshape\.co\.uk/ });
    expect(first).toHaveAttribute("href", "/app/keyword-research/lookup_1/results/1");
    expect(first).toHaveTextContent("madebyshape.co.uk/");
    expect(first).toHaveAttribute("title", "MadeByShape: Web Design Agency\nmadebyshape.co.uk/");
  });

  it("adds the keyword to the list picked, or opens New list with it", async () => {
    const mutation = await open();

    const add = card("keywordResearch.keyword.addToList");
    expect(within(add).getByText("keywordResearch.keyword.addNote")).toBeInTheDocument();
    await act(async () => {
      fireEvent.click(within(add).getByRole("button", { name: "keywordResearch.keyword.add" }));
    });
    expect(mutation("addToResearchList")).toHaveBeenCalledWith({ listId: "list_1", items: [{ keyword: "web design agency", locationCode: 2826 }] });
    expect(within(add).getByText("keywordResearch.lookup.addedTo Web design – London")).toBeInTheDocument();

    fireEvent.change(within(add).getByLabelText("keywordResearch.keyword.list"), { target: { value: "new" } });
    fireEvent.click(within(add).getByRole("button", { name: "keywordResearch.keyword.add" }));
    expect(nav.push).toHaveBeenCalledWith("/app/keyword-research/lists/new?keyword=web+design+agency&country=2826&lookup=lookup_1&site=site_1");
  });

  it("links to Google's results, the three kinds of idea and What the AI says, buying nothing on opening", async () => {
    const mutation = await open();

    const more = screen.getByRole("navigation", { name: "keywordResearch.keyword.more" });
    expect(within(more).getAllByRole("link").map((link) => link.getAttribute("href"))).toEqual([
      "/app/keyword-research/lookup_1/results",
      "/app/keyword-research/lookup_1/ideas?kind=terms",
      "/app/keyword-research/lookup_1/ideas?kind=questions",
      "/app/keyword-research/lookup_1/ideas?kind=also",
      "/app/keyword-research/lookup_1/ai",
    ]);
    expect(() => mutation("lookUp")).toThrow();
    expect(() => mutation("openIdeas")).toThrow();
    expect(() => mutation("openAnswers")).toThrow();
  });

  it("waits quietly while the agent buys, and fills in by itself", async () => {
    await open({ state: "WAITING" as never, overview: null as never, top: null as never, topResult: null as never });

    expect(screen.getAllByText("keywordResearch.lookup.waiting").length).toBeGreaterThan(0);
    expect(screen.getByText("keywordResearch.lookup.waitingNotice")).toBeInTheDocument();
    expect(screen.queryByText("keywordResearch.keyword.volume")).not.toBeInTheDocument();
  });

  it("says why a lookup failed in its own words, never the server's, with Look up again", async () => {
    const mutation = await open({ state: "FAILED" as never, problem: "NO_ANSWER", overview: null as never });

    const notice = screen.getByText("keywordResearch.problems.NO_ANSWER").closest("[data-part='notice']") as HTMLElement;
    await act(async () => {
      fireEvent.click(within(notice).getByRole("button", { name: "keywordResearch.lookup.again" }));
    });
    expect(mutation("lookUpAgain")).toHaveBeenCalledWith({ lookupId: "lookup_1" });
  });

  it("never passes sample figures off as real", async () => {
    await open({ sample: true });

    expect(screen.getByText("keywordResearch.sample")).toBeInTheDocument();
  });

  it("shows a read-only account the whole page, with nothing that changes a list", async () => {
    await open({ canLookUp: false });

    expect(within(box("keywordResearch.keyword.volume")).getByText("3,600")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "keywordResearch.keyword.addToList" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "keywordResearch.keyword.add" })).not.toBeInTheDocument();
  });

  it("reads a lookup that is not the company's as not found", async () => {
    await open(null);

    expect(screen.getByText("keywordResearch.lookup.notFoundTitle")).toBeInTheDocument();
  });
});
