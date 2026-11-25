import { cleanup, fireEvent, renderWithProviders as render, screen } from "@/src/test/renderWithProviders";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useScreenDay } from "@/src/test/realTime";
import { useAction, useMutation, useQuery } from "convex/react";

import { answerQueries } from "@/src/test/siteViewFixtures";
import { expectApprovedLook } from "@/src/test/lookOutline";
import GenerativeSearchPage from "./page";
import GenerativeMentionsPage from "./[siteId]/mentions/page";
import GenerativeSharePage from "./[siteId]/share-of-voice/page";
import GenerativeFanOutPage from "./[siteId]/fan-out/page";
import GenerativeQuestionPage from "./[siteId]/mentions/question/page";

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
// Share of voice (generative-search-share-of-voice-plan-2026-11-24.md): each website's count, [check][assistant], ChatGPT then Perplexity.
const SHARE = {
  websites: MENTIONS.websites,
  engines: ["chatgpt", "perplexity"],
  asked: [20, 20],
  steps: [{ day: "2026-10-05", lastDay: "2026-10-05" }, { day: "2026-11-15", lastDay: "2026-11-15" }],
  lines: [
    { websiteId: YOU, named: [[6, 2], [5, 3]] },
    { websiteId: HANDLES, named: [[1, 2], [3, 3]] },
    { websiteId: IRON, named: [[1, 4], [2, 2]] },
  ],
};
// Fan-out queries (generative-search-fan-out-plan-2026-11-24.md): searches the assistants ran, each with its place on Google.
const angle = (query: string, intent: string | null, times: number, position: { value: number | null } | null, tracked = false) => ({
  key: `${PERIOD}::${query}`, angle: query, prompt: PERIOD, query, queryText: query, otherWordings: [], intent, engines: ["chatgpt"],
  timesSeen: times, lastSeenDay: "2026-11-15", position: position ? { ...position, from: "CHECKED", day: "2026-11-15" } : null, page: null, tracked,
});
const ANGLES = {
  rows: [
    angle("buy brass door knobs handles online UK", "BUYING", 9, { value: null }),
    angle("buy kitchen cabinet handles online UK", "BUYING", 9, { value: 37 }),
    angle("UK supplier with biggest range of door handles", "BUYING", 6, { value: 4 }, true),
    angle("types of door handles", "RESEARCHING", 3, { value: null }),
    angle("door handles for Georgian property", null, 2, null),
  ],
  cut: null, own: true, wordings: 6, built: true, audit: null, tracking: { count: 1, limit: 200 },
};
const SITE = {
  siteId: "site_1", host: "morehandles.co.uk", relationship: "OWNED", ofHost: null, ofSiteId: null, websiteId: YOU, placeLabel: "United Kingdom",
  holds: [{ siteId: "site_1", host: "morehandles.co.uk", relationship: "OWNED", ofHost: null, ofSiteId: null, iconUrl: null }],
  checked: true, lastCheckedAt: Date.parse("2026-11-15T04:48:06Z"), latestDay: "2026-11-15", nextRunAt: null, heldFrom: "2026-10-05",
  counts: { aiNamed: 4, aiAsked: 4 },
};

// A question's own page (generative-search-question-plan-2026-11-25.md): each assistant's answer at each check.
const said = (pullId: string, engine: string, day: string, you: boolean, rivals: string[]) => ({ pullId, engine, day, you, rivals });
const QUESTION = {
  prompt: KITCHEN,
  websites: MENTIONS.websites,
  engines: ["chatgpt", "perplexity", "ai_mode"],
  waiting: ["ai_mode"],
  answers: [
    said("p_chatgpt_new", "chatgpt", "2026-11-15", true, [HANDLES]),
    said("p_perplexity_new", "perplexity", "2026-11-15", true, []),
    said("p_chatgpt_old", "chatgpt", "2026-10-15", false, []),
    said("p_perplexity_old", "perplexity", "2026-10-15", false, [HANDLES, IRON]),
  ],
  cut: false,
};
const OLDER_SAID = { text: "Some good shops:\n\n* **Handles4U** has a wide range.\n* **Screwfix** sells them too.", others: ["Screwfix", "Jim Lawrence"] };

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

describe("Share of voice, Way 1 as picked", () => {
  it("its look", async () => {
    nav.pathname = "/app/generative-search/site_1/share-of-voice";
    answer({ "sites:getMySite": SITE, "generativeSearch:generativeShare": SHARE });
    const { container } = render(<GenerativeSharePage />);
    await screen.findByText("Your share against your rivals");
    await expectApprovedLook(container, "generative-search-share-of-voice", "Way1", "Generative Search → Share of voice");
  });

  it("gives your share, place, closest rival and the assistant naming you most, and each business's move", async () => {
    nav.pathname = "/app/generative-search/site_1/share-of-voice";
    answer({ "sites:getMySite": SITE, "generativeSearch:generativeShare": SHARE });
    render(<GenerativeSharePage />);
    await screen.findByText("Your share against your rivals");
    // You: 16 of 34 named over both checks; 8 of 16 on 5 October, then 8 of 18 on 15 November.
    expect(screen.getAllByText("47%").length).toBeGreaterThan(0);
    expect(screen.getByText("Handles4U", { selector: "p, span, div" })).toBeInTheDocument();
    expect(screen.getByText("1st")).toBeInTheDocument();
    expect(screen.getByText("Out of 3 businesses you watch")).toBeInTheDocument();
    // ChatGPT named you 11 times of 18; Perplexity 5 of 16.
    expect(screen.getByText("61% share")).toBeInTheDocument();
    expect(screen.getByText("44% on 15 November, down from 50% on 5 October")).toBeInTheDocument();
    const rows = (await screen.findAllByRole("row")).map((row) => row.textContent ?? "");
    expect(rows.findIndex((text) => text.includes("More Handles"))).toBeLessThan(rows.findIndex((text) => text.includes("Handles4U")));
  });
});

describe("Fan-out queries, Way 3 as picked", () => {
  it("its look", async () => {
    nav.pathname = "/app/generative-search/site_1/fan-out";
    answer({ "sites:getMySite": SITE, "siteAngles:listAngles": ANGLES });
    const { container } = render(<GenerativeFanOutPage />);
    await screen.findByText("Where you rank for the searches the assistants ran");
    await expectApprovedLook(container, "generative-search-fan-out", "Way3", "Generative Search → Fan-out queries");
  });

  it("one line a row, with intent, times seen and your place, and how many are tracked", async () => {
    nav.pathname = "/app/generative-search/site_1/fan-out";
    answer({ "sites:getMySite": SITE, "siteAngles:listAngles": ANGLES });
    render(<GenerativeFanOutPage />);
    await screen.findByText("Where you rank for the searches the assistants ran");
    expect(screen.getByText("Click a search to see the question behind it. You're tracking 1 search on Google. You can track up to 200.")).toBeInTheDocument();
    const rows = (await screen.findAllByRole("row")).map((row) => row.textContent ?? "");
    expect(rows.find((text) => text.includes("buy kitchen cabinet handles online UK"))).toMatch(/Commercial.*9.*37/);
    expect(rows.find((text) => text.includes("door handles for Georgian property"))).toMatch(/Not checked yet/);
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

describe("A question's own page, as drawn on 25 November 2026", () => {
  const open = () => {
    nav.pathname = "/app/generative-search/site_1/mentions/question";
    nav.search = `question=${encodeURIComponent(KITCHEN)}`;
    answer({ "sites:getMySite": SITE, "generativeSearch:generativeQuestion": QUESTION, "generativeSearch:generativeAnswer": OLDER_SAID });
    return render(<GenerativeQuestionPage />);
  };

  it("its look", async () => {
    const { container } = open();
    await screen.findByText("Each assistant's answer at each check");
    await expectApprovedLook(container, "generative-search-question", "Question", "Generative Search → Mentions → a question");
  });

  it("puts the answers naming only rivals first, with the day first as dd/mm/yy, and opens the top one", async () => {
    open();
    await screen.findByText("Each assistant's answer at each check");
    const rows = screen.getAllByRole("row").slice(1);
    expect(rows[0]).toHaveTextContent(/^15\/10\/26Perplexity/);
    expect(screen.getAllByText("15/11/26")).toHaveLength(2);
    // The top answer starts open: who else it named, then its words.
    expect(screen.getByRole("button", { name: "Read Perplexity's answer on 15 October" })).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText("Who else Perplexity named")).toBeInTheDocument();
    expect(screen.getByText("Screwfix, Jim Lawrence")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Read ChatGPT's answer on 15 November" })).toHaveAttribute("aria-expanded", "false");
  });

  it("counts the answers in the three boxes, and says the assistant not asked yet", async () => {
    open();
    await screen.findByText("Named only your rivals");
    expect(screen.getByText("Out of 4 answers, 1 named only you.")).toBeInTheDocument();
    expect(screen.getByText(/Google AI Mode hasn't been asked this question yet\./)).toBeInTheDocument();
    expect(screen.getByText("Checked 2 times since 15 October")).toBeInTheDocument();
  });

  it("says so for a question that isn't on the website's list", async () => {
    nav.pathname = "/app/generative-search/site_1/mentions/question";
    nav.search = "question=someone%20else%27s";
    answer({ "sites:getMySite": SITE, "generativeSearch:generativeQuestion": null });
    render(<GenerativeQuestionPage />);
    expect(await screen.findAllByText("That question isn't on this website's list")).not.toHaveLength(0);
  });
});
