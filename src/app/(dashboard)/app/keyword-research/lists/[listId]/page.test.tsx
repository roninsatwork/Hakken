import { act, fireEvent, renderWithProviders as render, screen, within } from "@/src/test/renderWithProviders";
import { beforeEach, describe, expect, it, vi, afterEach } from "vitest";
import { useScreenDay } from "@/src/test/realTime";
import { useMutation, useQuery } from "convex/react";

import { LIST, LOOKUPS, answerResearch } from "@/src/test/keywordResearchFixtures";
import ResearchListPage from "./page";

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
  usePathname: () => "/app/keyword-research/lists/list_1",
  useSearchParams: () => new URLSearchParams(nav.search),
  useRouter: () => ({ replace: nav.replace, push: nav.push, back: vi.fn(), prefetch: vi.fn() }),
  useParams: () => ({ listId: "list_1" }),
}));
vi.mock("next/link", async () => (await import("@/src/test/screenMocks")).nextLink());
vi.mock("@/src/ui/components/layout/Header", () => ({ default: () => null }));
vi.mock("@/src/context/SystemSettingsContext", () => ({ useSystemSettings: () => ({ platformName: "Hakken" }) }));

function open(list: Partial<typeof LIST> | null = {}) {
  const mutation = answerResearch({
    "keywordResearch:researchList": list === null ? null : { ...LIST, ...list },
    "keywordResearch:pastLookups": LOOKUPS,
  });
  render(<ResearchListPage />);
  return mutation;
}

const bodyRows = () => within(screen.getByRole("table")).getAllByRole("row").slice(1);
const rowOf = (keyword: string) => bodyRows().find((row) => row.textContent?.includes(keyword)) as HTMLElement;
/** A figure box by its label: its whole text, label, figure and line. */
const figureText = (label: string) => screen.getByText(label).closest("[data-part='figure']")?.textContent;
const keywordsShown = () => bodyRows().map((row) => (row.textContent?.includes("surrey") ? "surrey" : row.textContent?.includes("near me") ? "near me" : "agency"));

/** Unticks one choice of a tick list in the table's box. */
function untick(list: string, choice: string) {
  fireEvent.click(screen.getByRole("button", { name: new RegExp(`^${list.replace(/\./g, "\\.")}`) }));
  fireEvent.click(within(screen.getByRole("group", { name: list })).getByLabelText(choice));
}

/**
 * A list's own page (board List of keyword-research-four-pages-plan-2026-12-03.md, opened from Research lists): its
 * keywords' figures, then track the ones ticked. No advice on it (advice-in-ask-hakken-2026-12-12.md). The list and the
 * tracked keywords never sync.
 */
describe("a research list", () => {
  beforeEach(() => {
    // A fixed day, the one after the fixtures' newest: the screens' calendar periods count from today (AGENTS.md, "A test whose rows carry fixed days runs on a fixed day").
    useScreenDay("2026-10-02");
    vi.mocked(useQuery).mockReset();
    vi.mocked(useMutation).mockReset();
    nav.push.mockClear();
    nav.search = "";
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("draws its header, notice, figures and keywords, the most searched first", () => {
    open();

    expect(screen.getByRole("heading", { level: 1, name: /Web design – London/ })).toBeInTheDocument();
    expect(screen.getByText("keywordResearch.list.pageDescription acme-agency.test")).toBeInTheDocument();
    expect(screen.getByText(/^keywordResearch\.list\.madeBy Anthony Basker/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /keywordResearch\.list\.back/ })).toHaveAttribute("href", "/app/keyword-research/lists");
    expect(screen.getByText("keywordResearch.list.notice acme-agency.test")).toBeInTheDocument();
    expect(screen.getByText("keywordResearch.list.keywordsDetail 1")).toBeInTheDocument();
    expect(screen.getByText("6,710")).toBeInTheDocument();
    // Facts from each row's position: one keyword with no page in the top 100, one whose page is below the top 3.
    expect(figureText("keywordResearch.past.figures.notInTop100")).toBe("keywordResearch.past.figures.notInTop1001keywordResearch.list.newPageDetail");
    expect(figureText("keywordResearch.list.belowTop3")).toBe("keywordResearch.list.belowTop31keywordResearch.list.improveDetail");

    expect(keywordsShown()).toEqual(["agency", "near me", "surrey"]);
    const rows = bodyRows();
    expect(rows[0]).toHaveTextContent("/custom-web-design-agency/");
    expect(rows[1]).toHaveTextContent("keywordResearch.list.noPage");
    // Not in the top 100 is a dash, never words (Anthony, 3 December 2026).
    expect(rows[1]).toHaveTextContent("–");
    expect(rows[1]).not.toHaveTextContent("sites.common.notOnPageOne");
    // A tracked keyword says so beside its name, with no column of its own.
    expect(rows[2]).toHaveTextContent("keywordResearch.list.trackedYes");
    expect(rows[0]).not.toHaveTextContent("keywordResearch.list.trackedYes");
    // A keyword looked up opens its lookup.
    expect(within(rows[0]).getByRole("link", { name: "web design agency" })).toHaveAttribute("href", "/app/keyword-research/lookup_1");
  });

  it("shows no advice: no Worth it column, filter, box or download column", () => {
    open();

    // Advice is the eye's, when pressed (AGENTS.md, "Advice only through the eye").
    expect(document.body.textContent).not.toMatch(/keywordResearch\.verdicts|worthIt|Worth it|Worth a new page|Improve your page/);
  });

  it("tracks the keywords ticked that aren't tracked yet, for the list's website, and says so", async () => {
    const mutation = open();

    expect(screen.getByRole("button", { name: "keywordResearch.list.tickToTrack" })).toBeDisabled();

    fireEvent.click(within(rowOf("near me")).getByRole("checkbox"));
    fireEvent.click(within(rowOf("surrey")).getByRole("checkbox"));
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "keywordResearch.list.track 1 acme-agency.test" }));
    });

    expect(mutation("trackFromResearchList")).toHaveBeenCalledWith({ listId: "list_1", keywords: ["web design agency near me"] });
    expect(screen.getByText("keywordResearch.list.nowTracked 1 acme-agency.test")).toBeInTheDocument();
  });

  it("ticks every keyword on the page at once", () => {
    open();

    fireEvent.click(screen.getByRole("checkbox", { name: "keywordResearch.list.tickAll" }));

    expect(screen.getByRole("button", { name: "keywordResearch.list.track 2 acme-agency.test" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "keywordResearch.list.takeOff 3" })).toBeEnabled();
  });

  it("takes the keywords ticked off the list, leaving them tracked", async () => {
    const mutation = open();

    expect(screen.queryByRole("button", { name: /keywordResearch\.list\.takeOff/ })).not.toBeInTheDocument();
    fireEvent.click(within(rowOf("surrey")).getByRole("checkbox"));
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "keywordResearch.list.takeOff 1" }));
    });

    expect(mutation("removeFromResearchList")).toHaveBeenCalledWith({ listId: "list_1", items: [{ keyword: "web design agency surrey", locationCode: 2826 }] });
    expect(mutation("trackFromResearchList")).not.toHaveBeenCalled();
    expect(screen.getByText("keywordResearch.list.takenOff 1")).toBeInTheDocument();
  });

  it("narrows with the Tracked tick list", () => {
    open();

    untick("keywordResearch.list.trackedFilter", "keywordResearch.list.trackedChoices.tracked");
    expect(keywordsShown()).toEqual(["agency", "near me"]);
  });

  it("opens Rename on its own page, and asks before deleting the list", async () => {
    const mutation = open();

    fireEvent.click(screen.getByRole("button", { name: "keywordResearch.lists.rename" }));
    expect(nav.push).toHaveBeenCalledWith("/app/keyword-research/lists/list_1/rename");

    fireEvent.click(screen.getByRole("button", { name: "keywordResearch.lists.delete" }));
    expect(mutation("deleteResearchList")).not.toHaveBeenCalled();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "keywordResearch.lists.deleteConfirm" }));
    });
    expect(mutation("deleteResearchList")).toHaveBeenCalledWith({ listId: "list_1" });
    expect(nav.push).toHaveBeenCalledWith("/app/keyword-research/lists");
  });

  it("cannot track a list measured against no website, and says why", () => {
    open({ host: null, siteId: null });

    expect(screen.getByText("keywordResearch.list.noticeNoWebsite")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "keywordResearch.list.tickToTrack" })).not.toBeInTheDocument();
    expect(screen.getByText("keywordResearch.list.noteNoWebsite")).toBeInTheDocument();
    // With no website there is no position to count, but keywords can still come off the list.
    expect(figureText("keywordResearch.list.belowTop3")).toBe("keywordResearch.list.belowTop3–keywordResearch.list.improveDetail");
    expect(screen.getByRole("checkbox", { name: "keywordResearch.list.tickAll" })).toBeInTheDocument();
  });

  it("shows a read-only account the list, with no ticks, Track, take off, rename or delete", () => {
    open({ canChange: false });

    expect(bodyRows()).toHaveLength(3);
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "keywordResearch.list.tickToTrack" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "keywordResearch.lists.rename" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "keywordResearch.lists.delete" })).not.toBeInTheDocument();
  });

  it("reads a list that is not the company's as not found", () => {
    open(null);

    expect(screen.getByText("keywordResearch.list.notFoundTitle")).toBeInTheDocument();
  });
});
