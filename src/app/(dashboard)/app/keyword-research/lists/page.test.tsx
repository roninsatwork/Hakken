import { act, fireEvent, renderWithProviders as render, screen, within } from "@/src/test/renderWithProviders";
import { beforeEach, describe, expect, it, vi, afterEach } from "vitest";
import { useScreenDay } from "@/src/test/realTime";
import { useMutation, useQuery } from "convex/react";

import { LISTS, LOOKUPS, SETUP, STARTS, answerResearch } from "@/src/test/keywordResearchFixtures";
import ResearchListsPage from "./page";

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
  usePathname: () => "/app/keyword-research/lists",
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ replace: vi.fn(), push: nav.push, back: vi.fn(), prefetch: vi.fn() }),
  useParams: () => ({}),
}));
vi.mock("next/link", async () => (await import("@/src/test/screenMocks")).nextLink());
vi.mock("@/src/ui/components/layout/Header", () => ({ default: () => null }));
vi.mock("@/src/context/SystemSettingsContext", () => ({ useSystemSettings: () => ({ platformName: "Hakken" }) }));

function open(setup: unknown = SETUP) {
  const mutation = answerResearch({
    "keywordResearch:researchSetup": setup,
    "keywordResearch:pastLookups": LOOKUPS,
    "keywordResearch:researchLists": LISTS,
    "keywordResearchCompetitors:competitorStarts": STARTS,
  });
  render(<ResearchListsPage />);
  return mutation;
}

/** The table's rows, under its heading row. */
const rows = () => within(screen.getByRole("table")).getAllByRole("row").slice(1);

/**
 * Keyword research → Research lists (board Lists2 of keyword-research-four-pages-plan-2026-12-03.md): four boxes, then
 * every list, each opening its own page, with Rename and Delete on its row.
 */
describe("Keyword research's Research lists page", () => {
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

  it("counts the lists in four boxes and lists them, the last changed first", () => {
    open();

    expect(screen.getByText("keywordResearch.lists.figures.lists").parentElement).toHaveTextContent("2");
    expect(screen.getByText("keywordResearch.lists.figures.keywords").parentElement).toHaveTextContent("15");
    expect(screen.getByText("keywordResearch.lists.figures.volume").parentElement).toHaveTextContent("14,510");
    expect(screen.getByText("keywordResearch.lists.figures.trackedShort").parentElement).toHaveTextContent("1");

    expect(rows()[0]).toHaveTextContent("Web design – London");
    expect(rows()[0]).toHaveTextContent("acme-agency.test");
    expect(rows()[1]).toHaveTextContent("keywordResearch.lists.noWebsite");

    fireEvent.click(rows()[1]);
    expect(nav.push).toHaveBeenCalledWith("/app/keyword-research/lists/list_2");
  });

  it("opens New list and Rename on pages of their own, and asks before deleting a list", async () => {
    const mutation = open();

    fireEvent.click(screen.getByRole("button", { name: /keywordResearch\.lists\.newList/ }));
    expect(nav.push).toHaveBeenCalledWith("/app/keyword-research/lists/new");

    fireEvent.click(within(rows()[0]).getByRole("button", { name: "keywordResearch.lists.rename" }));
    expect(nav.push).toHaveBeenCalledWith("/app/keyword-research/lists/list_1/rename");

    fireEvent.click(within(rows()[0]).getByRole("button", { name: "keywordResearch.lists.delete" }));
    expect(mutation("deleteResearchList")).not.toHaveBeenCalled();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "keywordResearch.lists.deleteConfirm" }));
    });
    expect(mutation("deleteResearchList")).toHaveBeenCalledWith({ listId: "list_1" });
  });

  it("shows a read-only account the lists, with nothing that changes them", () => {
    open({ ...SETUP, canLookUp: false });

    expect(rows()).toHaveLength(2);
    expect(screen.queryByRole("button", { name: /keywordResearch\.lists\.newList/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "keywordResearch.lists.rename" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "keywordResearch.lists.delete" })).not.toBeInTheDocument();
  });
});
