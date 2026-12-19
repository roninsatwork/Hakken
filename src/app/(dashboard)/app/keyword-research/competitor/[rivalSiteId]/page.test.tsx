import { act, fireEvent, renderWithProviders as render, screen, within } from "@/src/test/renderWithProviders";
import { beforeEach, describe, expect, it, vi, afterEach } from "vitest";
import { useScreenDay } from "@/src/test/realTime";
import { useMutation, useQuery } from "convex/react";

import { GAP, LISTS, SETUP, STARTS, answerResearch } from "@/src/test/keywordResearchFixtures";
import CompetitorStartPage from "./page";

const nav = vi.hoisted(() => ({ search: "site=site_1", push: vi.fn(), replace: vi.fn() }));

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
  usePathname: () => "/app/keyword-research/competitor/rival_1",
  useSearchParams: () => new URLSearchParams(nav.search),
  useRouter: () => ({ replace: nav.replace, push: nav.push, back: vi.fn(), prefetch: vi.fn() }),
  useParams: () => ({ rivalSiteId: "rival_1" }),
}));
vi.mock("next/link", async () => (await import("@/src/test/screenMocks")).nextLink());
vi.mock("@/src/ui/components/layout/Header", () => ({ default: () => null }));
vi.mock("@/src/context/SystemSettingsContext", () => ({ useSystemSettings: () => ({ platformName: "Hakken" }) }));

function open(gap: Partial<typeof GAP> | null = {}, setup: Partial<typeof SETUP> = {}) {
  const mutation = answerResearch({
    "keywordResearch:researchSetup": { ...SETUP, ...setup },
    "keywordResearch:researchLists": LISTS,
    "keywordResearchCompetitors:competitorStarts": STARTS,
    "keywordResearchCompetitors:competitorGap": gap === null ? null : { ...GAP, ...gap },
  });
  render(<CompetitorStartPage />);
  return mutation;
}

const bodyRows = () => within(screen.getByRole("table")).getAllByRole("row").slice(1);

/**
 * A competitor's own page (board TrackedSite of keyword-research-four-pages-plan-2026-12-03.md): what a competitor
 * ranks for that the website doesn't, from what Visibility holds, opened from Competitors.
 */
describe("a competitor's page", () => {
  beforeEach(() => {
    // A fixed day, the one after the fixtures' newest: the screens' calendar periods count from today (AGENTS.md, "A test whose rows carry fixed days runs on a fixed day").
    useScreenDay("2026-10-02");
    vi.mocked(useQuery).mockReset();
    vi.mocked(useMutation).mockReset();
    nav.push.mockClear();
    nav.search = "site=site_1";
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("lists the competitor's keywords the website doesn't rank for, the most searched first, under three boxes", () => {
    open();

    expect(screen.getByRole("heading", { name: "plugandplaydesign.co.uk" })).toBeInTheDocument();
    expect(screen.getByText("keywordResearch.start.pageDescription plugandplaydesign.co.uk")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /keywordResearch\.start\.back/ })).toHaveAttribute("href", "/app/keyword-research/competitors");

    // Its content gap, its organic keywords and the visits the gap brings it. No count of keywords it's above you on.
    expect(screen.getByText("keywordResearch.start.thatYouDont").parentElement).toHaveTextContent("3");
    expect(screen.getByText("keywordResearch.start.ranksForShort").parentElement).toHaveTextContent("4,120");
    expect(screen.queryByText("keywordResearch.start.aboveYou")).not.toBeInTheDocument();
    expect(screen.getByText("keywordResearch.start.visits").parentElement).toHaveTextContent("12,800");

    const rows = bodyRows();
    expect(rows.map((row) => within(row).getAllByRole("cell")[1].textContent)).toEqual([
      "how much does a website cost uk",
      "web design agency london",
      "web design guildford",
    ]);
    // Its position, the volume, the difficulty and the visits it brings, the visits whole.
    for (const figure of ["12", "2,400", "46", "42"]) expect(rows[0]).toHaveTextContent(figure);
    expect(screen.getByText("keywordResearch.start.note 2")).toBeInTheDocument();
    expect(screen.getByText("ui.tableBar.keywords 3")).toBeInTheDocument();
  });

  it("narrows to a search intent with a tick list", () => {
    open();

    fireEvent.click(screen.getByRole("button", { name: /^keywordResearch\.past\.intent/ }));
    fireEvent.click(within(screen.getByRole("group", { name: "keywordResearch.past.intent" })).getByLabelText("sites.common.intents.RESEARCHING"));

    expect(bodyRows().map((row) => within(row).getAllByRole("cell")[1].textContent)).toEqual(["web design agency london", "web design guildford"]);
  });

  it("asks Websites to prepare the gap while it is not there, and waits", () => {
    const mutation = open({ preparing: true, rows: [] });

    expect(mutation("ensureSiteListCopy")).toHaveBeenCalledWith({ siteId: "site_1", list: "gap" });
    expect(screen.queryByText("how much does a website cost uk")).not.toBeInTheDocument();
  });

  it("looks a keyword up in the website's own country when it is opened, and adds the ticked ones to a list", async () => {
    const mutation = open();

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "web design guildford" }));
    });
    expect(mutation("lookUp")).toHaveBeenCalledWith({ keywords: ["web design guildford"], locationCode: 2826, siteId: "site_1" });
    expect(nav.push).toHaveBeenCalledWith("/app/keyword-research/lookup_new");

    // Ticking, or clicking a row's figures, buys nothing more: only the keyword itself opens a lookup.
    fireEvent.click(within(bodyRows()[0]).getByRole("checkbox"));
    fireEvent.click(within(bodyRows()[0]).getAllByRole("cell").at(-1)!);
    expect(mutation("lookUp")).toHaveBeenCalledTimes(1);
    await act(async () => {
      fireEvent.change(screen.getByLabelText("keywordResearch.add.label"), { target: { value: "list_2" } });
    });
    expect(mutation("addToResearchList")).toHaveBeenCalledWith({ listId: "list_2", items: [{ keyword: "how much does a website cost uk", locationCode: 2826 }] });
    expect(screen.getByText("keywordResearch.start.added 1 AI services")).toBeInTheDocument();
  });

  it("reads a competitor not watched beside the website as not found", () => {
    open(null);

    expect(screen.getByText("keywordResearch.start.notFoundTitle")).toBeInTheDocument();
  });

  it("shows a read-only account the gap, with nothing that buys or changes", () => {
    open({}, { canLookUp: false });

    expect(bodyRows()).toHaveLength(3);
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("keywordResearch.add.label")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "web design guildford" })).not.toBeInTheDocument();
    // Nothing to click, so no note about clicking.
    expect(screen.queryByText(/^keywordResearch\.start\.note/)).not.toBeInTheDocument();
  });
});
