import { cleanup, fireEvent, renderWithProviders as render, screen } from "@/src/test/renderWithProviders";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useScreenDay } from "@/src/test/realTime";
import { useAction, useMutation, useQuery } from "convex/react";

import { answerQueries } from "@/src/test/siteViewFixtures";
import { expectApprovedLook } from "@/src/test/lookOutline";
import GenerativeSearchPage from "./page";
import GenerativeMentionsPage from "./[siteId]/mentions/page";

/**
 * Generative Search's screens hold to the boards Anthony agreed on "Mentions, redrawn" on 24 November 2026
 * (docs/plans/active/generative-search-mentions-plan-2026-11-24.md; the boards in
 * docs/plans/assets/generative-search-mentions/): the section's list of websites, and a website's Mentions. Each is
 * rendered with sample figures in English and read as the outline saved beside its board.
 */

const nav = vi.hoisted(() => ({ pathname: "/app/generative-search", search: "" }));

vi.mock("convex/react", async () => (await import("@/src/test/screenMocks")).convexReact());
vi.mock("next/navigation", () => ({
  usePathname: () => nav.pathname,
  useSearchParams: () => new URLSearchParams(nav.search),
  useRouter: () => ({ replace: vi.fn(), push: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
  useParams: () => ({ siteId: "site_1" }),
}));
vi.mock("next/link", async () => (await import("@/src/test/screenMocks")).nextLink());
vi.mock("@/src/context/SystemSettingsContext", () => ({ useSystemSettings: () => ({ platformName: "Hakken" }) }));
// The top bar is the app's, held by its own tests; the list page draws it above its title.
vi.mock("@/src/ui/components/layout/Header", () => ({ default: () => null }));

const PLAN = "generative-search-mentions";
const YOU = "w_you";
const IRON = "w_iron";
const HANDLES = "w_handles";
const KITCHEN = "Where can I buy kitchen cabinet handles online in the UK?";
const BEST = "What are the best websites for door handles and ironmongery in the UK?";
const PERIOD = "What are the best door handles for a period property?";

const SITES = [{ siteId: "site_1", host: "morehandles.co.uk", iconUrl: null, questions: 10, namedYou: 14, onlyRivals: 1 }];
const MENTIONS = {
  websites: [
    { websiteId: YOU, siteId: "site_1", host: "morehandles.co.uk", name: "More Handles", isYou: true, iconUrl: null },
    { websiteId: HANDLES, siteId: "site_2", host: "handles4u.co.uk", name: "Handles4U", isYou: false, iconUrl: null },
    { websiteId: IRON, siteId: "site_3", host: "ironmongerydirect.co.uk", name: null, isYou: false, iconUrl: null },
  ],
  engines: ["chatgpt", "perplexity", "claude", "ai_mode"],
  waiting: ["ai_mode"],
  newestDay: "2026-11-15",
  rows: [
    { prompt: BEST, you: 4, rivals: [{ websiteId: HANDLES, count: 2 }, { websiteId: IRON, count: 3 }] },
    { prompt: KITCHEN, you: 0, rivals: [{ websiteId: HANDLES, count: 3 }] },
    { prompt: PERIOD, you: 0, rivals: [] },
  ],
};
const line = (websiteId: string, named: number[]) => ({ websiteId, points: ["2026-10-05", "2026-10-15"].map((day, at) => ({ day, lastDay: day, named: named[at] })) });
const LINES = [line(YOU, [14, 11]), line(HANDLES, [6, 10]), line(IRON, [8, 8])];
const SITE = {
  siteId: "site_1", host: "morehandles.co.uk", relationship: "OWNED", ofHost: null, ofSiteId: null, websiteId: YOU, placeLabel: "United Kingdom",
  holds: [{ siteId: "site_1", host: "morehandles.co.uk", relationship: "OWNED", ofHost: null, ofSiteId: null, iconUrl: null }],
  checked: true, lastCheckedAt: Date.parse("2026-11-15T04:48:06Z"), latestDay: "2026-11-15", nextRunAt: null, heldFrom: "2026-10-05",
  counts: { aiNamed: 4, aiAsked: 4 },
};

function answer(queries: Record<string, unknown>) {
  vi.mocked(useQuery).mockImplementation(answerQueries(queries));
  vi.mocked(useMutation).mockImplementation((() => vi.fn()) as never);
  vi.mocked(useAction).mockImplementation((() => vi.fn()) as never);
}

beforeEach(() => {
  // A fixed day, after the fixtures' newest: the screens' calendar periods count from today (AGENTS.md).
  useScreenDay("2026-11-24");
  vi.mocked(useQuery).mockReset();
  vi.mocked(useMutation).mockReset();
  vi.mocked(useAction).mockReset();
  nav.search = "";
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("Generative Search's looks, as drawn", () => {
  it("the list of websites", async () => {
    nav.pathname = "/app/generative-search";
    answer({ "generativeSearch:listGenerativeSites": SITES });
    const { container } = render(<GenerativeSearchPage />);
    await screen.findByText("Your websites, and how AI assistants answer what your customers ask.");
    await expectApprovedLook(container, PLAN, "GenerativeSearch", "Generative Search → the list of websites");
  });

  it("Mentions", async () => {
    nav.pathname = "/app/generative-search/site_1/mentions";
    answer({ "sites:getMySite": SITE, "generativeSearch:generativeMentions": MENTIONS, "generativeSearch:generativeMentionsSeries": LINES });
    const { container } = render(<GenerativeMentionsPage />);
    await screen.findByText("How often AI assistants name you and your rivals");
    await expectApprovedLook(container, PLAN, "Mentions", "Generative Search → Mentions");
  });
});

describe("Mentions, as agreed on the canvas", () => {
  it("shows each question once, the questions naming only rivals first, with how many assistants named you", async () => {
    nav.pathname = "/app/generative-search/site_1/mentions";
    answer({ "sites:getMySite": SITE, "generativeSearch:generativeMentions": MENTIONS, "generativeSearch:generativeMentionsSeries": LINES });
    render(<GenerativeMentionsPage />);
    const rows = await screen.findAllByRole("row");
    const questions = rows.map((row) => row.textContent ?? "").filter((text) => /\?/.test(text));
    expect(questions).toHaveLength(3);
    expect(questions[0]).toContain(KITCHEN);
    expect(questions[2]).toContain(BEST);
    expect(screen.getByText("From each assistant's newest answer, on 15 Nov 2026. Google AI Mode hasn't been asked yet.")).toBeInTheDocument();
  });

  it("asks the chart for you and the rivals named most, from every assistant answering, and only the ticked questions once ticked", async () => {
    nav.pathname = "/app/generative-search/site_1/mentions";
    answer({ "sites:getMySite": SITE, "generativeSearch:generativeMentions": MENTIONS, "generativeSearch:generativeMentionsSeries": LINES });
    render(<GenerativeMentionsPage />);
    await screen.findByText("How often AI assistants name you and your rivals");
    const asked = () => vi.mocked(useQuery).mock.calls.map(([, args]) => args).filter((args): args is { websites: string[]; engines: string[]; prompts: string[] } => typeof args === "object" && args !== null && "websites" in args).at(-1);
    expect(asked()).toMatchObject({ websites: [YOU, HANDLES, IRON], engines: ["chatgpt", "perplexity", "claude"], prompts: [] });
    fireEvent.click(screen.getByRole("checkbox", { name: `Count “${KITCHEN}” on the chart` }));
    expect(asked()).toMatchObject({ prompts: [KITCHEN] });
    expect(screen.getByText(/Only the question you've ticked is counted\./)).toBeInTheDocument();
  });
});
