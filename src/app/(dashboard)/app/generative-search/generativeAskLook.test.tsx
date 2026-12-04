import { cleanup, fireEvent, renderWithProviders as render, screen, waitFor } from "@/src/test/renderWithProviders";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useScreenDay } from "@/src/test/realTime";
import { useAction, useMutation, useQuery } from "convex/react";

import { answerQueries, convexPath } from "@/src/test/siteViewFixtures";
import { expectApprovedLook } from "@/src/test/lookOutline";
import GenerativeSiteLayout from "./[siteId]/layout";
import GenerativeAskPage from "./[siteId]/ask/page";
import GenerativeAskedPage from "./[siteId]/ask/question/page";
import GenerativeTrackedPage from "./[siteId]/tracked/page";

/**
 * Ask AI assistants, a question you asked and Tracked questions hold to the boards Anthony agreed on 25 November 2026
 * ("Yes, build them"; docs/plans/active/generative-search-ask-plan-2026-11-25.md, boards in
 * docs/plans/assets/generative-search-ask/). Each is rendered with sample figures in English and read as the outline
 * saved beside its board.
 */

const nav = vi.hoisted(() => ({ pathname: "/app/generative-search/site_1/ask", search: "", push: vi.fn() }));

vi.mock("convex/react", async () => (await import("@/src/test/screenMocks")).convexReact());
vi.mock("next/navigation", () => ({
  usePathname: () => nav.pathname,
  useSearchParams: () => new URLSearchParams(nav.search),
  useRouter: () => ({ replace: vi.fn(), push: nav.push, back: vi.fn(), prefetch: vi.fn() }),
  useParams: () => ({ siteId: "site_1" }),
}));
vi.mock("next/link", async () => (await import("@/src/test/screenMocks")).nextLink());
vi.mock("@/src/context/SystemSettingsContext", () => ({ useSystemSettings: () => ({ platformName: "Hakken" }) }));
vi.mock("@/src/ui/components/layout/Header", () => ({ default: () => null }));

const PLAN = "generative-search-ask";
const YOU = "w_you";
const HANDLES = "w_handles";
const IRON = "w_iron";
const ASKED = "Where can I buy solid brass door handles for a Victorian house?";
const MATT = "Which UK shop sells the best matt black door handles?";
const KITCHEN = "Where can I buy kitchen cabinet handles online in the UK?";

const SITE = {
  siteId: "site_1", host: "morehandles.co.uk", relationship: "OWNED", ofHost: null, ofSiteId: null, websiteId: YOU, placeLabel: "United Kingdom",
  holds: [{ siteId: "site_1", host: "morehandles.co.uk", relationship: "OWNED", ofHost: null, ofSiteId: null, iconUrl: null }],
  checked: true, lastCheckedAt: Date.parse("2026-11-15T04:48:06Z"), latestDay: "2026-11-15", nextRunAt: null, heldFrom: "2026-10-05",
  counts: { aiNamed: 4, aiAsked: 4, questionsSetUp: true, questionsPaused: false },
};
const WEBSITES = [
  { websiteId: YOU, siteId: "site_1", host: "morehandles.co.uk", name: "More Handles", isYou: true, iconUrl: null },
  { websiteId: HANDLES, siteId: "site_2", host: "handles4u.co.uk", name: "Handles4U", isYou: false, iconUrl: null },
  { websiteId: IRON, siteId: "site_3", host: "ironmongerydirect.co.uk", name: "IronmongeryDirect", isYou: false, iconUrl: null },
];
const SETUP = { engines: ["chatgpt", "perplexity", "ai_mode", "claude"], perQuestion: 10, perCheck: 6, left: 8240, switchedOn: true, tracked: 11, limit: 25 };
const at = (iso: string) => Date.parse(iso);
const ASKED_ROWS = [
  { askId: "ask_1", prompt: ASKED, askedAt: at("2026-11-23T16:40:00Z"), asked: 4, answered: 3, namedYou: 2, tracked: false },
  { askId: "ask_2", prompt: MATT, askedAt: at("2026-11-22T10:05:00Z"), asked: 4, answered: 4, namedYou: 1, tracked: true },
];
const ANSWERS = {
  prompt: ASKED,
  askedAt: at("2026-11-23T16:40:00Z"),
  tracked: false,
  websites: WEBSITES,
  answers: [
    { engine: "chatgpt", pullId: "p_chatgpt", state: "ANSWERED", at: at("2026-11-23T16:41:00Z"), you: true, rivals: [HANDLES] },
    { engine: "perplexity", pullId: "p_perplexity", state: "WAITING", at: null, you: false, rivals: [] },
    { engine: "ai_mode", pullId: "p_ai_mode", state: "ANSWERED", at: at("2026-11-23T16:42:00Z"), you: false, rivals: [HANDLES, IRON] },
    { engine: "claude", pullId: "p_claude", state: "ANSWERED", at: at("2026-11-23T16:42:00Z"), you: true, rivals: [] },
  ],
};
const OPENED = {
  text: "For a Victorian house, choose solid brass.\n\n* **More Handles** has a big range.\n* **Handles4U** has lever handles.",
  others: ["Jim Lawrence"],
  stance: "RECOMMENDED",
  linked: ["/door-handles.html"],
  app: null,
};
const TRACKED = {
  rows: [
    { prompt: MATT, engines: ["chatgpt", "perplexity", "ai_mode", "claude"], answeredBy: 4, namedYou: 1, addedAt: at("2026-11-22T10:06:00Z") },
    { prompt: KITCHEN, engines: ["chatgpt", "perplexity", "claude"], answeredBy: 3, namedYou: 0, addedAt: at("2026-10-02T09:00:00Z") },
  ],
  perCheck: 6,
  limit: 25,
};

const calls = vi.hoisted(() => ({ ask: vi.fn(), track: vi.fn(), stop: vi.fn() }));

function answer(queries: Record<string, unknown>) {
  vi.mocked(useQuery).mockImplementation(answerQueries(queries));
  vi.mocked(useMutation).mockImplementation(((reference: unknown) => {
    const name = convexPath(reference);
    if (name.endsWith("askQuestion")) return calls.ask;
    if (name.endsWith("trackAsked")) return calls.track;
    if (name.endsWith("stopTracking")) return calls.stop;
    return vi.fn();
  }) as never);
  vi.mocked(useAction).mockImplementation((() => vi.fn()) as never);
}

beforeEach(() => {
  useScreenDay("2026-11-24");
  vi.mocked(useQuery).mockReset();
  vi.mocked(useMutation).mockReset();
  vi.mocked(useAction).mockReset();
  nav.search = "";
  nav.push.mockReset();
  calls.ask.mockReset().mockResolvedValue("ask_new");
  calls.track.mockReset().mockResolvedValue(null);
  calls.stop.mockReset().mockResolvedValue(null);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("Ask AI assistants, as drawn on 25 November 2026", () => {
  const open = () => {
    nav.pathname = "/app/generative-search/site_1/ask";
    answer({ "sites:getMySite": SITE, "generativeAsk:askSetup": SETUP, "generativeAsk:askedQuestions": ASKED_ROWS });
    return render(<GenerativeAskPage />);
  };

  it("its look", async () => {
    const { container } = open();
    await screen.findByText(ASKED);
    await expectApprovedLook(container, PLAN, "Ask", "Generative Search → Ask AI assistants");
  });

  it("says what asking costs and the credits left, and asks the assistants ticked, then opens the question", async () => {
    open();
    expect(await screen.findByText("A question costs 10 credits, whether you tick one assistant or all of them. You have 8,240 credits left.")).toBeInTheDocument();
    const ask = screen.getByRole("button", { name: "Ask" });
    expect(ask).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Your question"), { target: { value: "Who sells brass door knobs in the UK?" } });
    fireEvent.click(ask);
    await waitFor(() => expect(calls.ask).toHaveBeenCalledWith({ siteId: "site_1", prompt: "Who sells brass door knobs in the UK?", engines: ["chatgpt", "perplexity", "ai_mode", "claude"] }));
    await waitFor(() => expect(nav.push).toHaveBeenCalledWith("/app/generative-search/site_1/ask/question?ask=ask_new"));
  });

  it("lists each question asked, newest first, with its answers so far and whether it's tracked", async () => {
    open();
    await screen.findByText(ASKED);
    const rows = screen.getAllByRole("row").slice(1);
    expect(rows[0]).toHaveTextContent(/23\/11\/263 of 42 of 3/);
    expect(rows[1]).toHaveTextContent(/22\/11\/264 of 41 of 4Tracked/);
    expect(screen.getByRole("link", { name: ASKED })).toHaveAttribute("href", "/app/generative-search/site_1/ask/question?ask=ask_1");
  });

  it("says so while asking is switched off, and can't ask", async () => {
    nav.pathname = "/app/generative-search/site_1/ask";
    answer({ "sites:getMySite": SITE, "generativeAsk:askSetup": { ...SETUP, switchedOn: false }, "generativeAsk:askedQuestions": [] });
    render(<GenerativeAskPage />);
    expect(await screen.findByText("Your company's regular checks are switched off, so you can't ask a question now. Ask us to switch them on.")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Your question"), { target: { value: "Who sells brass door knobs in the UK?" } });
    expect(screen.getByRole("button", { name: "Ask" })).toBeDisabled();
    expect(screen.getByText("You haven't asked a question yet.")).toBeInTheDocument();
  });
});

describe("A question you asked, as drawn on 25 November 2026", () => {
  const open = (asked: unknown = ANSWERS) => {
    nav.pathname = "/app/generative-search/site_1/ask/question";
    nav.search = "ask=ask_1";
    answer({ "sites:getMySite": SITE, "generativeAsk:askedQuestion": asked, "generativeAsk:askSetup": SETUP, "generativeAsk:askedAnswer": OPENED });
    return render(<GenerativeAskedPage />);
  };

  it("its look", async () => {
    const { container } = open();
    await screen.findByText("What each assistant said");
    await expectApprovedLook(container, PLAN, "Asked", "Generative Search → Ask AI assistants → a question you asked");
  });

  it("fills each answer in as it comes, says who's still answering, and opens an answer only when it's pressed", async () => {
    open();
    expect(await screen.findAllByText("Perplexity is still answering")).not.toHaveLength(0);
    expect(screen.getByText("Still answering")).toBeInTheDocument();
    expect(screen.getByText("Out of 3 answers so far, 1 named only you.")).toBeInTheDocument();
    // Every answer starts closed (Anthony, 4 December 2026: "i dont want any accordion to be open as default").
    expect(screen.getByRole("button", { name: "Read ChatGPT's answer" })).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByText("Recommended you")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Read ChatGPT's answer" }));
    expect(screen.getByRole("button", { name: "Read ChatGPT's answer" })).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText("Recommended you")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Read Perplexity's answer" })).toBeNull();
    expect(screen.getByText("Track it and it's asked again at every check, so you can see how the answers change. That costs 6 credits a check.")).toBeInTheDocument();
  });

  it("tracks the question, and once tracked says so in place of the button", async () => {
    open();
    fireEvent.click(await screen.findByRole("button", { name: "Track this question" }));
    await waitFor(() => expect(calls.track).toHaveBeenCalledWith({ siteId: "site_1", askId: "ask_1" }));
    cleanup();
    open({ ...ANSWERS, tracked: true });
    expect(await screen.findByText("It's asked again at every check. You'll find it on Tracked questions and in Mentions. You track 11 questions, and you can track up to 25.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Track this question" })).toBeNull();
  });

  it("says so for a question not asked for this website", async () => {
    open(null);
    expect(await screen.findAllByText("That question wasn't asked for this website")).not.toHaveLength(0);
  });
});

describe("Tracked questions, as drawn on 25 November 2026", () => {
  const open = () => {
    nav.pathname = "/app/generative-search/site_1/tracked";
    answer({ "sites:getMySite": SITE, "generativeAsk:trackedQuestions": TRACKED });
    return render(<GenerativeTrackedPage />);
  };

  it("its look", async () => {
    const { container } = open();
    await screen.findByText(MATT);
    await expectApprovedLook(container, PLAN, "Tracked", "Generative Search → Tracked questions");
  });

  it("counts the questions, what a check costs and how many named you, newest first", async () => {
    open();
    await screen.findByText(MATT);
    expect(screen.getByText("You can track up to 25")).toBeInTheDocument();
    // Two questions at 6 credits each, whatever number of assistants each goes to.
    expect(screen.getByText("12")).toBeInTheDocument();
    expect(screen.getByText("6 credits for each question")).toBeInTheDocument();
    expect(screen.getByText("Out of the 2 questions you track")).toBeInTheDocument();
    const rows = screen.getAllByRole("row").slice(1);
    expect(rows[0]).toHaveTextContent(MATT);
    expect(screen.getByRole("link", { name: KITCHEN })).toHaveAttribute("href", `/app/generative-search/site_1/mentions/question?question=${encodeURIComponent(KITCHEN)}`);
  });

  it("stops tracking a question only after a yes", async () => {
    open();
    fireEvent.click(await screen.findByRole("button", { name: `Stop tracking “${KITCHEN}”` }));
    expect(await screen.findByText("Stop tracking this question?")).toBeInTheDocument();
    expect(calls.stop).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Stop tracking" }));
    await waitFor(() => expect(calls.stop).toHaveBeenCalledWith({ siteId: "site_1", prompt: KITCHEN }));
  });
});

describe("The section's menu", () => {
  it("lists Ask AI assistants and Tracked questions under Your questions, and opens them with no questions set up", async () => {
    nav.pathname = "/app/generative-search/site_1/tracked";
    answer({ "sites:getMySite": { ...SITE, counts: { ...SITE.counts, questionsSetUp: false } } });
    render(<GenerativeSiteLayout><p>The page itself</p></GenerativeSiteLayout>);
    expect(await screen.findByText("Your questions")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Ask AI assistants" })).toHaveAttribute("href", "/app/generative-search/site_1/ask");
    expect(screen.getByText("The page itself")).toBeInTheDocument();

    cleanup();
    nav.pathname = "/app/generative-search/site_1/mentions";
    render(<GenerativeSiteLayout><p>The page itself</p></GenerativeSiteLayout>);
    await screen.findByText("Your questions");
    expect(screen.queryByText("The page itself")).toBeNull();
  });
});
