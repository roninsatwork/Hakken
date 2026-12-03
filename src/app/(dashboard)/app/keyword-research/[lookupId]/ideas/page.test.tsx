import { act, fireEvent, renderWithProviders as render, screen, within } from "@/src/test/renderWithProviders";
import { beforeEach, describe, expect, it, vi, afterEach } from "vitest";
import { useScreenDay } from "@/src/test/realTime";
import { useAction, useMutation, useQuery } from "convex/react";

import { ANSWERS, IDEAS, LISTS, OVERVIEW, SETUP, answerResearch } from "@/src/test/keywordResearchFixtures";
import LookupLayout from "../layout";
import LookupIdeasPage from "./page";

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
  usePathname: () => "/app/keyword-research/lookup_1/ideas",
  useSearchParams: () => new URLSearchParams(nav.search),
  useRouter: () => ({ replace: nav.replace, push: nav.push, back: vi.fn(), prefetch: vi.fn() }),
  useParams: () => ({ lookupId: "lookup_1" }),
}));
vi.mock("next/link", async () => (await import("@/src/test/screenMocks")).nextLink());
vi.mock("@/src/ui/components/layout/Header", () => ({ default: () => null }));
vi.mock("@/src/context/SystemSettingsContext", () => ({ useSystemSettings: () => ({ platformName: "Hakken" }) }));

async function open(ideas: Partial<typeof IDEAS> = {}, overview: Partial<typeof OVERVIEW> = {}) {
  const mutation = answerResearch({
    "keywordResearch:lookupOverview": { ...OVERVIEW, ...overview },
    "keywordResearch:researchSetup": SETUP,
    "keywordResearch:researchLists": LISTS,
    "keywordResearchIdeas:lookupIdeas": { ...IDEAS, ...ideas },
    "keywordResearchAnswers:lookupAnswers": ANSWERS,
  });
  await act(async () => {
    render(<LookupLayout><LookupIdeasPage /></LookupLayout>);
  });
  return mutation;
}

const bodyRows = () => within(screen.getByRole("table")).getAllByRole("row").slice(1);
/** The box a label heads. */
const box = (label: string) => screen.getByText(label, { selector: "[data-part='figure'] *" }).closest("[data-part='figure']") as HTMLElement;
/** Ticks a choice off in a tick list, by the list's label and the choice's. */
const untick = (list: string, choice: string) => {
  fireEvent.click(screen.getByRole("button", { name: new RegExp(list) }));
  fireEvent.click(screen.getByRole("checkbox", { name: choice }));
};
const rowOf = (keyword: string) => bodyRows().find((row) => row.textContent?.includes(keyword)) as HTMLElement;

/**
 * Keyword ideas (board Ideas2 of keyword-research-four-pages-plan-2026-12-03.md): a page for each kind, Matching terms,
 * Questions and Also rank for, in the keyword's header; four boxes, then the ideas. Tick to add to a list, open one to
 * look it up.
 */
describe("a lookup's Keyword ideas", () => {
  beforeEach(() => {
    // A fixed day, the one after the fixtures' newest: the screens' calendar periods count from today (AGENTS.md, "A test whose rows carry fixed days runs on a fixed day").
    useScreenDay("2026-10-02");
    vi.mocked(useQuery).mockReset();
    vi.mocked(useMutation).mockReset();
    vi.mocked(useAction).mockReset();
    nav.push.mockClear();
    nav.search = "";
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("is a page for the kind in the address, in the keyword's header, with no switch between kinds", async () => {
    nav.search = "kind=questions";
    await open();

    expect(screen.getByRole("heading", { level: 1, name: "keywordResearch.ideas.kinds.questions.title" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "web design agency" })).toHaveAttribute("href", "/app/keyword-research/lookup_1");
    expect(screen.getByText("keywordResearch.page.volume 3600")).toBeInTheDocument();
    expect(screen.getByText("keywordResearch.page.kd 64")).toBeInTheDocument();
    expect(screen.getByText(/keywordResearch\.page\.checkedOn/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /keywordResearch\.past\.title/ })).toHaveAttribute("aria-current", "page");
    expect(screen.queryByRole("navigation", { name: "keywordResearch.lookup.menu" })).not.toBeInTheDocument();
    expect(screen.queryByRole("radio")).not.toBeInTheDocument();
  });

  it("puts four one-line boxes first: how many ideas, their search volume, the easy ones and the ones you rank for", async () => {
    await open();

    // Four ideas of this kind, out of the four of each of the three kinds the fixtures hold.
    expect(box("keywordResearch.ideas.kinds.terms.title")).toHaveTextContent("4");
    expect(box("keywordResearch.ideas.kinds.terms.title")).toHaveTextContent("keywordResearch.ideas.countDetail 12");
    expect(box("keywordResearch.ideas.volume")).toHaveTextContent("4,920");
    expect(box("keywordResearch.ideas.easy")).toHaveTextContent("2");
    expect(box("keywordResearch.ideas.ranks")).toHaveTextContent("3");
  });

  it("lists the ideas the most searched first, a keyword and five figures a row, with where the website stands", async () => {
    await open();

    const headings = within(screen.getByRole("table")).getAllByRole("columnheader").map((cell) => cell.textContent).slice(1);
    expect(headings).toEqual([
      "keywordResearch.columns.keyword",
      "keywordResearch.columns.volume",
      "keywordResearch.columns.kd",
      "keywordResearch.columns.intent",
      "keywordResearch.columns.position",
      "keywordResearch.ideas.page",
    ]);
    const rows = bodyRows();
    expect(rows[0]).toHaveTextContent("web design agency near me");
    expect(rows[0]).toHaveTextContent("2,900");
    // No cost per click (Anthony, 2026-11-03, on every guessed money figure: "Yes, all of it").
    expect(rows[0]).not.toHaveTextContent("$7.10");
    expect(screen.queryByRole("columnheader", { name: "keywordResearch.columns.cpc" })).not.toBeInTheDocument();
    expect(rowOf("web design agency london")).toHaveTextContent("/web-design-london/");
    expect(screen.getByText("ui.tableBar.keywords 4")).toBeInTheDocument();
    expect(screen.getByText("keywordResearch.ideas.note 2 30")).toBeInTheDocument();
  });

  it("buys what is missing once, as it opens", async () => {
    const mutation = await open();

    expect(mutation("openIdeas")).toHaveBeenCalledTimes(1);
    expect(mutation("openIdeas")).toHaveBeenCalledWith({ lookupId: "lookup_1" });
  });

  it("narrows to the ideas the website ranks for, and by KD, with tick lists inside the table's box", async () => {
    await open();

    untick("keywordResearch.ideas.you", "keywordResearch.ideas.yous.not");
    fireEvent.keyDown(document, { key: "Escape" });
    untick("keywordResearch.ideas.kd", "keywordResearch.ideas.bands.medium");
    fireEvent.keyDown(document, { key: "Escape" });
    untick("keywordResearch.ideas.kd", "keywordResearch.ideas.bands.hard");

    expect(bodyRows().map((row) => within(row).getAllByRole("cell")[1].textContent)).toEqual(["how to choose a web design agency", "web design agency surrey"]);
  });

  it("adds the ticked ideas to a list, or opens New list with them", async () => {
    const mutation = await open();

    const add = screen.getByLabelText("keywordResearch.add.label");
    expect(add).toBeDisabled();
    fireEvent.click(within(rowOf("near me")).getByRole("checkbox"));
    fireEvent.click(within(rowOf("surrey")).getByRole("checkbox"));
    // Ticking, or clicking a row's figures, buys nothing: only the keyword itself opens a lookup.
    fireEvent.click(within(rowOf("surrey")).getAllByRole("cell").at(-1)!);
    expect(mutation("lookUp")).not.toHaveBeenCalled();
    await act(async () => {
      fireEvent.change(add, { target: { value: "list_1" } });
    });
    expect(mutation("addToResearchList")).toHaveBeenCalledWith({
      listId: "list_1",
      items: [{ keyword: "web design agency near me", locationCode: 2826 }, { keyword: "web design agency surrey", locationCode: 2826 }],
    });
    expect(screen.getByText("keywordResearch.ideas.added 1 Web design – London")).toBeInTheDocument();

    fireEvent.click(within(rowOf("london")).getByRole("checkbox"));
    fireEvent.change(screen.getByLabelText("keywordResearch.add.label"), { target: { value: "new" } });
    expect(nav.push).toHaveBeenCalledWith(
      "/app/keyword-research/lists/new?keyword=web+design+agency+london&country=2826&site=site_1&back=%2Fapp%2Fkeyword-research%2Flookup_1%2Fideas%3Fkind%3Dterms",
    );
  });

  it("looks an idea up when it is opened, at the usual cost", async () => {
    const mutation = await open();

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "web design agency surrey" }));
    });
    expect(mutation("lookUp")).toHaveBeenCalledWith({ keywords: ["web design agency surrey"], locationCode: 2826, siteId: "site_1" });
    expect(nav.push).toHaveBeenCalledWith("/app/keyword-research/lookup_new");
  });

  it("waits while the ideas are bought, says why when they could not be, and never passes samples off as real", async () => {
    await open({ state: "WAITING", rows: [], counts: { TERMS: null, QUESTIONS: null, ALSO_RANK: null } });
    expect(screen.getByText("keywordResearch.ideas.waiting")).toBeInTheDocument();
    expect(screen.getByText("keywordResearch.ideas.waitingRow")).toBeInTheDocument();
  });

  it("says why the ideas failed", async () => {
    await open({ state: "FAILED", problem: "SPEND_LIMIT" });
    expect(screen.getByText("keywordResearch.problems.SPEND_LIMIT")).toBeInTheDocument();
  });

  it("never passes sample ideas off as real", async () => {
    await open({ sample: true });
    expect(screen.getByText("keywordResearch.sample")).toBeInTheDocument();
  });

  it("shows a read-only account the ideas, with nothing that buys or changes", async () => {
    const mutation = await open({}, { canLookUp: false });

    expect(bodyRows()).toHaveLength(4);
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("keywordResearch.add.label")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "web design agency surrey" })).not.toBeInTheDocument();
    expect(mutation("openIdeas")).not.toHaveBeenCalled();
  });
});
