import { fireEvent, renderWithProviders as render, screen, waitFor, within } from "@/src/test/renderWithProviders";
import { beforeEach, describe, expect, it, vi, afterEach } from "vitest";
import { useScreenDay } from "@/src/test/realTime";
import { useMutation, useQuery } from "convex/react";

import { LISTS, LOOKUPS, SETUP, STARTS, answerResearch } from "@/src/test/keywordResearchFixtures";
import PastLookupsPage from "./page";

const nav = vi.hoisted(() => ({ push: vi.fn() }));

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
  usePathname: () => "/app/keyword-research/past",
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ replace: vi.fn(), push: nav.push, back: vi.fn(), prefetch: vi.fn() }),
  useParams: () => ({}),
}));
vi.mock("next/link", async () => (await import("@/src/test/screenMocks")).nextLink());
vi.mock("@/src/ui/components/layout/Header", () => ({ default: () => null }));
vi.mock("@/src/context/SystemSettingsContext", () => ({ useSystemSettings: () => ({ platformName: "Hakken" }) }));

function open() {
  answerResearch({
    "keywordResearch:researchSetup": SETUP,
    "keywordResearch:pastLookups": LOOKUPS,
    "keywordResearch:researchLists": LISTS,
    "keywordResearchCompetitors:competitorStarts": STARTS,
  });
  render(<PastLookupsPage />);
}

/** The table's rows, under its heading row. */
const rows = () => within(screen.getByRole("table")).getAllByRole("row").slice(1);
const keywords = () => rows().map((row) => within(row).getAllByRole("cell")[0].textContent);

/** Unticks one choice of a tick list in the table's box. */
function untick(list: string, choice: string) {
  fireEvent.click(screen.getByRole("button", { name: new RegExp(`^${list.replace(/\./g, "\\.")}`) }));
  fireEvent.click(within(screen.getByRole("group", { name: list })).getByLabelText(choice));
}

/**
 * Keyword research → Past lookups (board Past2 of keyword-research-four-pages-plan-2026-12-03.md): four boxes, then
 * every keyword looked up, newest first, each opening its own page.
 */
describe("Keyword research's Past lookups page", () => {
  beforeEach(() => {
    // A fixed day, the one after the fixtures' newest: the screens' calendar periods count from today (AGENTS.md, "A test whose rows carry fixed days runs on a fixed day").
    useScreenDay("2026-10-02");
    vi.mocked(useQuery).mockReset();
    vi.mocked(useMutation).mockReset();
    nav.push.mockClear();
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("counts what was looked up in four boxes", () => {
    open();

    // Three lookups since 28 September; one in the top 10; one not in the top 100; one under 30 difficulty.
    expect(screen.getByText("keywordResearch.past.figures.lookedUpShort").parentElement).toHaveTextContent("3");
    expect(screen.getByText(/^keywordResearch\.past\.figures\.since .*28/)).toBeInTheDocument();
    expect(screen.getByText("keywordResearch.past.figures.top10").parentElement).toHaveTextContent("1");
    expect(screen.getByText("keywordResearch.past.figures.notInTop100").parentElement).toHaveTextContent("1");
    expect(screen.getByText("keywordResearch.past.figures.easy").parentElement).toHaveTextContent("2");
  });

  it("lists every lookup newest first, in five columns, each opening its own page", () => {
    open();

    expect(keywords()).toEqual(["web design agency", "brand identity prism", "website redesign cost"]);
    expect(rows()[0]).toHaveTextContent("3,600");
    expect(rows()[0]).toHaveTextContent("64");
    expect(rows()[0]).toHaveTextContent("18");
    // Read, and not in Google's top 100: a dash, never words (Anthony, 3 December 2026).
    expect(rows()[2]).toHaveTextContent("–");
    expect(rows()[2]).not.toHaveTextContent("sites.common.notOnPageOne");
    expect(screen.getByRole("link", { name: "web design agency" })).toHaveAttribute("href", "/app/keyword-research/lookup_1");

    fireEvent.click(rows()[1]);
    expect(nav.push).toHaveBeenCalledWith("/app/keyword-research/lookup_2");
  });

  it("narrows by search intent and by country with tick lists", () => {
    open();

    untick("keywordResearch.past.intent", "keywordResearch.intents.commercial");
    expect(keywords()).toEqual(["brand identity prism"]);

    untick("keywordResearch.past.country", "United Kingdom");
    expect(screen.getByText("keywordResearch.past.noMatch")).toBeInTheDocument();
  });

  it("finds a keyword by the start of its words", async () => {
    open();

    fireEvent.change(screen.getByPlaceholderText("keywordResearch.past.search"), { target: { value: "prism" } });

    await waitFor(() => expect(keywords()).toEqual(["brand identity prism"]));
  });
});
