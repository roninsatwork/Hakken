import { act, fireEvent, renderWithProviders as render, screen } from "@/src/test/renderWithProviders";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useMutation, useQuery } from "convex/react";

import { answerQueries, convexPath } from "@/src/test/siteViewFixtures";
import { AccessLevelProvider } from "@/src/ui/components/screens/AccessLevel";
import GenerativeFanOutPage from "./page";

const nav = vi.hoisted(() => ({ search: "", replace: vi.fn(), push: vi.fn() }));

vi.mock("convex/react", async () => (await import("@/src/test/screenMocks")).convexReact());
// The shared mock, with the values a wording is given written after its key.
vi.mock("next-intl", async () => {
  const base = (await import("@/src/test/screenMocks")).nextIntl();
  return {
    ...base,
    useTranslations: (namespace: string) => {
      const t = (key: string, values?: Record<string, unknown>) => [`${namespace}.${key}`, ...Object.values(values ?? {})].join(" ");
      return Object.assign(t, { rich: t });
    },
  };
});
vi.mock("next/navigation", () => ({
  usePathname: () => "/app/generative-search/site_1/fan-out",
  useSearchParams: () => new URLSearchParams(nav.search),
  useRouter: () => ({ replace: nav.replace, push: nav.push, back: vi.fn(), prefetch: vi.fn() }),
  useParams: () => ({ siteId: "site_1" }),
}));
vi.mock("next/link", async () => (await import("@/src/test/screenMocks")).nextLink());
vi.mock("@/src/context/SystemSettingsContext", () => ({ useSystemSettings: () => ({ platformName: "Hakken" }) }));

/** A topic as the server sends it: ronins.co.uk's, as dev held them on 2026-09-29. */
function angle(query: string, tracked: boolean, otherWordings: string[] = []) {
  return {
    key: `who can help::${query}`, angle: query, prompt: "who are good ai consultants for my SME in London, UK",
    query, queryText: query, otherWordings, intent: "BUYING", engines: ["chatgpt"], timesSeen: 4, lastSeenDay: "2026-09-29",
    position: { value: 8, from: "CHECKED", day: "2026-09-29" }, page: null, tracked,
  };
}

const PROMPT = "who are good ai consultants for my SME in London, UK";

/** A search the company added itself, which no assistant ran. */
const added = { key: `${PROMPT}::own`, prompt: PROMPT, query: "ai training for small firms", queryText: "AI training for small firms", intent: null, tracked: true };

function open(tracking: { count: number; limit: number }, role?: string) {
  const mutations = {
    track: vi.fn(async () => null),
    remove: vi.fn(async () => ({ wasTicked: true })),
    restore: vi.fn(async () => ({ ticked: true })),
  };
  vi.mocked(useMutation).mockImplementation(((reference: unknown) => {
    const name = convexPath(reference);
    if (name.endsWith("removeSiteFanOutQuery")) return mutations.remove;
    if (name.endsWith("restoreSiteFanOutQuery")) return mutations.restore;
    return mutations.track;
  }) as never);
  vi.mocked(useQuery).mockImplementation(answerQueries({
    "sites:getMySite": { host: "ronins.co.uk", counts: { pages: 66 } },
    "siteAngles:listAngles": {
      rows: [
        angle("AI consultants for SMEs in London UK", false, ["AI consultants SME London UK"]),
        angle("logo design services London UK", true),
      ],
      added: [added],
      cut: null, own: true, wordings: 3, built: true, audit: null, tracking, assistants: ["chatgpt", "perplexity", "claude"],
    },
  }));
  const view = render(role ? <AccessLevelProvider role={role} policy="app"><GenerativeFanOutPage /></AccessLevelProvider> : <GenerativeFanOutPage />);
  return { ...mutations, view };
}

const headings = () => screen.getAllByRole("columnheader").map((cell) => cell.textContent ?? "");

/**
 * The Track tick (Anthony, 2026-09-29): the company's own people choose which
 * fan-out queries are checked on Google every run, on the page that lists them.
 */
describe("the Fan-out queries page's Track tick", () => {
  beforeEach(() => {
    vi.mocked(useQuery).mockReset();
    nav.push.mockClear();
  });

  it("tracks a topic by its wordings, and stops tracking one, without opening the search", async () => {
    const { track } = open({ count: 1, limit: 200 });
    expect(screen.getByText(/generativeSearch\.fanOut\.table\.tracking 1 200/)).toBeInTheDocument();

    await act(async () => {
      fireEvent.click(screen.getByLabelText(/generativeSearch\.fanOut\.table\.trackLabel AI consultants for SMEs in London UK/));
    });
    expect(track).toHaveBeenCalledWith({
      siteId: "site_1",
      prompt: "who are good ai consultants for my SME in London, UK",
      queries: ["AI consultants for SMEs in London UK", "AI consultants SME London UK"],
      track: true,
    });

    await act(async () => {
      fireEvent.click(screen.getByLabelText(/generativeSearch\.fanOut\.table\.untrackLabel logo design services London UK/));
    });
    expect(track).toHaveBeenLastCalledWith(expect.objectContaining({ queries: ["logo design services London UK"], track: false }));
    expect(nav.push).not.toHaveBeenCalled();
  });

  it("at the limit, a search not tracked cannot be ticked, and says why; one tracked can still be unticked", () => {
    open({ count: 200, limit: 200 });
    expect(screen.getByLabelText(/trackLabel AI consultants/)).toBeDisabled();
    expect(screen.getByLabelText(/untrackLabel logo design/)).not.toBeDisabled();
  });
});

/**
 * The page as drawn and approved on 5 December 2026 (clients-make-their-own-changes-plan-2026-12-05.md,
 * `docs/plans/assets/clients-add-their-own/Main.dc.html`): one line a row, three tick lists inside the table's box, and
 * the client's own add, change and delete, with an undo straight after a delete.
 */
describe("the Fan-out queries page the client changes", () => {
  beforeEach(() => {
    vi.mocked(useQuery).mockReset();
    vi.mocked(useMutation).mockReset();
    nav.push.mockClear();
    nav.search = "";
  });

  it("has the search and four more columns, then its buttons, and three tick lists inside the table's box", () => {
    const { view } = open({ count: 2, limit: 200 });
    const columns = headings();
    const order = ["columns.search", "columns.assistants", "columns.seen", "columns.lastRun", "columns.track"].map((key) => columns.findIndex((text) => text.includes(`generativeSearch.fanOut.table.${key}`)));
    expect(order.every((index) => index >= 0)).toBe(true);
    expect([...order].sort((left, right) => left - right)).toEqual(order);
    expect(columns.some((text) => /intent|place/i.test(text))).toBe(false);

    const controls = view.container.querySelector('[data-part="table-controls"]');
    for (const filter of ["table.show", "table.assistant", "table.question"]) {
      expect(controls?.textContent).toContain(`generativeSearch.fanOut.${filter}`);
    }
  });

  it("lists a search the company added, with no assistants, times or day of its own", () => {
    open({ count: 2, limit: 200 });
    const row = screen.getByText("AI training for small firms").closest("tr");
    expect(row?.querySelectorAll('[title="generativeSearch.fanOut.table.addedByYou"]').length).toBe(3);
  });

  it("opens Add a search, and a search's own Change page with its question and words", () => {
    open({ count: 2, limit: 200 });
    fireEvent.click(screen.getByRole("button", { name: "generativeSearch.fanOut.add" }));
    expect(nav.push).toHaveBeenLastCalledWith("/app/generative-search/site_1/fan-out/add");

    fireEvent.click(screen.getByLabelText("generativeSearch.fanOut.table.change logo design services London UK"));
    expect(nav.push).toHaveBeenLastCalledWith(`/app/generative-search/site_1/fan-out/change?question=${encodeURIComponent(PROMPT)}&search=${encodeURIComponent("logo design services London UK")}`);
  });

  it("deletes a search after a yes, then puts it back with Undo, tracked as it was", async () => {
    const { remove, restore } = open({ count: 2, limit: 200 });
    fireEvent.click(screen.getByLabelText("generativeSearch.fanOut.table.delete logo design services London UK"));
    expect(remove).not.toHaveBeenCalled();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "generativeSearch.fanOut.confirm.delete" }));
    });
    expect(remove).toHaveBeenCalledWith({ siteId: "site_1", prompt: PROMPT, query: "logo design services London UK" });
    expect(screen.getByText("generativeSearch.fanOut.deleted logo design services London UK")).toBeInTheDocument();

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "generativeSearch.fanOut.undo" }));
    });
    expect(restore).toHaveBeenCalledWith({ siteId: "site_1", prompt: PROMPT, query: "logo design services London UK", ticked: true });
    expect(screen.queryByText("generativeSearch.fanOut.deleted logo design services London UK")).toBeNull();
  });

  it("gives a company's member every button", () => {
    open({ count: 2, limit: 200 }, "USER");
    expect(screen.getByRole("button", { name: "generativeSearch.fanOut.add" })).toBeInTheDocument();
    expect(screen.getByLabelText(/table\.delete logo design/)).toBeInTheDocument();
  });

  it.each(["READ_ONLY", "AUDITOR"])("shows %s whether each search is tracked, and no buttons", (role) => {
    open({ count: 2, limit: 200 }, role);
    expect(screen.queryByRole("button", { name: "generativeSearch.fanOut.add" })).toBeNull();
    expect(screen.queryByLabelText(/trackLabel/)).toBeNull();
    expect(screen.queryByLabelText(/table\.(change|delete) /)).toBeNull();
    expect(headings().some((text) => text.includes("sites.aiSearched.columns.tracked"))).toBe(true);
  });
});
