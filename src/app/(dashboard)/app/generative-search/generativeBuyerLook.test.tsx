import { cleanup, fireEvent, renderWithProviders as render, screen, waitFor, within } from "@/src/test/renderWithProviders";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useScreenDay } from "@/src/test/realTime";
import { useQuery } from "convex/react";

import { answerQueries } from "@/src/test/siteViewFixtures";
import { expectApprovedLook } from "@/src/test/lookOutline";
import GenerativeSiteLayout from "./[siteId]/layout";
import GenerativeBuyerQuestionsPage from "./[siteId]/buyer-questions/page";
import GenerativeBuyerQuestionPage from "./[siteId]/buyer-questions/question/page";

/**
 * Buyer questions and a buyer question's page hold to the boards Anthony picked on 4 December 2026: the list's Way 2
 * ("tis one") and the question's Way 1 ("this one"), redrawn the same day with who named you and who didn't (List2 and
 * Question4, "Yes, match them"; docs/plans/active/generative-search-buyer-questions-plan-2026-12-04.md, boards in
 * docs/plans/assets/generative-search-buyer-questions/). Each is rendered with sample figures in English and read as the
 * outline saved beside its board, taken from the board itself.
 */

const nav = vi.hoisted(() => ({ pathname: "/app/generative-search/site_1/buyer-questions", search: "", push: vi.fn() }));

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

const PLAN = "generative-search-buyer-questions";
const VENTURES = "Which venture studio in London helps new founders build a product?";
const APPS = "Who builds apps for start-ups in London?";
const NAME = "Is Ronins good to work with for AI and apps in London?";
const GUIDE = "How do I write a brief for a new app?";
const ENGINES = ["chatgpt", "perplexity", "gemini", "claude", "ai_mode"];

const SITE = {
  siteId: "site_1", host: "ronins.co.uk", relationship: "OWNED", ofHost: null, ofSiteId: null, websiteId: "w_you", placeLabel: "United Kingdom",
  holds: [{ siteId: "site_1", host: "ronins.co.uk", relationship: "OWNED", ofHost: null, ofSiteId: null, iconUrl: null }],
  checked: true, lastCheckedAt: Date.parse("2026-12-02T04:48:06Z"), latestDay: "2026-12-02", nextRunAt: null, heldFrom: "2026-10-05",
  counts: { aiNamed: 4, aiAsked: 4, questionsSetUp: true, questionsPaused: false },
};
const WRITTEN = Date.UTC(2026, 9, 11, 6);
const LIST = {
  writtenAt: WRITTEN,
  engines: ENGINES,
  perCheck: 6,
  trackLimit: 10,
  rows: [
    { prompt: APPS, kind: "SEARCH", from: "app developers london", volume: 1_300, answeredBy: ENGINES, namedBy: [] },
    { prompt: VENTURES, kind: "SEARCH", from: "ventures studio", volume: 9_900, answeredBy: ENGINES, namedBy: ["chatgpt", "gemini"] },
    { prompt: NAME, kind: "NAME", from: "your name", volume: null, answeredBy: ENGINES, namedBy: ["claude"] },
    { prompt: GUIDE, kind: "GUIDE", from: "writing an app brief", volume: null, answeredBy: [], namedBy: [] },
  ],
};
const QUESTION = {
  prompt: VENTURES, kind: "SEARCH", from: "ventures studio", volume: 9_900, writtenAt: WRITTEN, engines: ENGINES,
  answeredBy: ["chatgpt", "perplexity", "gemini"], namedBy: ["chatgpt", "gemini"], askedDay: "2026-12-02",
  position: 15, page: { path: "/venture-studio/", address: "https://ronins.co.uk/venture-studio/" }, perQuestion: 10,
  websites: [
    { websiteId: "w_you", siteId: "site_1", host: "ronins.co.uk", name: "Ronins", isYou: true, iconUrl: null },
    { websiteId: "w_rival", siteId: "site_2", host: "rivalstudio.co.uk", name: "Rival Studio", isYou: false, iconUrl: null },
  ],
  byAssistant: [
    { engine: "chatgpt", day: "2026-12-02", pullId: "p_chatgpt", namedYou: true, rivals: [] },
    { engine: "perplexity", day: "2026-12-02", pullId: "p_perplexity", namedYou: false, rivals: ["w_rival"] },
    { engine: "gemini", day: "2026-12-01", pullId: "p_gemini", namedYou: true, rivals: ["w_rival"] },
    { engine: "claude", day: null, pullId: null, namedYou: null, rivals: [] },
    { engine: "ai_mode", day: null, pullId: null, namedYou: null, rivals: [] },
  ],
};
/** One assistant's answer, opened in its row. */
const OPENED = {
  text: "For a venture studio in London, look at **Rival Studio** and **Ronins**.",
  others: ["Founders Factory"],
  stance: "RECOMMENDED",
  linked: ["/about/"],
  app: null,
};
/** The assistants a cell draws, by the names their logos carry. */
const logosIn = (cell: HTMLElement) => within(cell).queryAllByRole("img").map((logo) => logo.getAttribute("aria-label"));

const answer = (queries: Record<string, unknown>) => vi.mocked(useQuery).mockImplementation(answerQueries(queries));

beforeEach(() => {
  useScreenDay("2026-12-04");
  vi.mocked(useQuery).mockReset();
  nav.search = "";
  nav.push.mockReset();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("Buyer questions, as picked on 4 December 2026", () => {
  const open = (list: unknown = LIST) => {
    nav.pathname = "/app/generative-search/site_1/buyer-questions";
    answer({ "sites:getMySite": SITE, "generativeBuyer:buyerQuestions": list });
    return render(<GenerativeBuyerQuestionsPage />);
  };

  it("its look", async () => {
    const { container } = open();
    await screen.findByText(VENTURES);
    await expectApprovedLook(container, PLAN, "List2", "Generative Search → Buyer questions");
  });

  it("counts the questions, what a check costs and how many named you, and says they don't count towards tracking", async () => {
    open();
    await screen.findByText(VENTURES);
    expect(screen.getByText("Written on 11 October")).toBeInTheDocument();
    // Four questions at 6 credits each, whatever number of assistants each goes to.
    expect(screen.getByText("24")).toBeInTheDocument();
    expect(screen.getByText("6 credits for each question")).toBeInTheDocument();
    expect(screen.getByText("Out of the 4 buyer questions")).toBeInTheDocument();
    expect(screen.getByText("Buyer questions don't count towards the 10 questions you can track.")).toBeInTheDocument();
  });

  it("lists the most searched first, with the assistants that named you and those that didn't, and opens a question's page", async () => {
    open();
    await screen.findByText(VENTURES);
    const rows = screen.getAllByRole("row").slice(1);
    const cells = (row: HTMLElement) => within(row).getAllByRole("cell");
    expect(rows[0]).toHaveTextContent(VENTURES);
    expect(logosIn(cells(rows[0])[2])).toEqual(["ChatGPT", "Gemini"]);
    expect(logosIn(cells(rows[0])[3])).toEqual(["Perplexity", "Claude", "Google AI Mode"]);
    // Answered by all five and named by none: No one named you, and every assistant is under Not named.
    expect(cells(rows[1])[2]).toHaveTextContent("No one");
    expect(logosIn(cells(rows[1])[3])).toEqual(["ChatGPT", "Perplexity", "Gemini", "Claude", "Google AI Mode"]);
    // A question no assistant has answered yet shows a dash in both.
    const guide = cells(rows.find((row) => row.textContent?.includes(GUIDE))!);
    expect([guide[2], guide[3]].map((cell) => cell.textContent)).toEqual(["–", "–"]);
    expect(screen.getByRole("link", { name: VENTURES })).toHaveAttribute("href", `/app/generative-search/site_1/buyer-questions/question?question=${encodeURIComponent(VENTURES)}`);
  });

  it("counts only the assistants ticked", async () => {
    open();
    await screen.findByText(VENTURES);
    expect(within(document.querySelector<HTMLElement>("[data-part='figures']")!).getByText("Named you").closest("[data-part='figure']")).toHaveTextContent("2");
    fireEvent.click(screen.getByRole("button", { name: /Assistants/ }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Claude" }));
    await waitFor(() => expect(within(document.querySelector<HTMLElement>("[data-part='figures']")!).getByText("Named you").closest("[data-part='figure']")).toHaveTextContent("1"));
    expect(screen.queryByRole("img", { name: "Claude" })).toBeNull();
  });

  it("sorts by Not named, the most first, with the questions not answered yet last", async () => {
    // A heading's order is kept in the address, as every Sites table's is.
    nav.search = "sort=notNamed";
    open();
    await screen.findByText(VENTURES);
    expect(screen.getAllByRole("row").slice(1).map((row) => within(row).getAllByRole("cell")[0].textContent)).toEqual([APPS, NAME, VENTURES, GUIDE]);
  });

  it("says so for a website with no buyer questions", async () => {
    open({ ...LIST, writtenAt: null, rows: [] });
    expect(await screen.findByText("No buyer questions have been written for this website.")).toBeInTheDocument();
  });
});

describe("A buyer question's page, as picked on 4 December 2026", () => {
  const open = (question: unknown = QUESTION) => {
    nav.pathname = "/app/generative-search/site_1/buyer-questions/question";
    nav.search = `question=${encodeURIComponent(VENTURES)}`;
    answer({ "sites:getMySite": SITE, "generativeBuyer:buyerQuestion": question, "generativeBuyer:buyerAnswer": OPENED });
    return render(<GenerativeBuyerQuestionPage />);
  };

  it("its look", async () => {
    const { container } = open();
    await screen.findByText("About this question");
    await expectApprovedLook(container, PLAN, "Question4", "Generative Search → Buyer questions → a question");
  });

  it("says when it was written and asked, who named you, and what it was written from", async () => {
    open();
    await screen.findByText("About this question");
    expect(screen.getByText("Written on 11 October")).toBeInTheDocument();
    expect(screen.getByText("Asked on 2 December")).toBeInTheDocument();
    expect(screen.getAllByRole("img", { name: "ChatGPT" })).toHaveLength(2);
    expect(screen.getByText("ventures studio")).toBeInTheDocument();
    expect(screen.getByText("9,900")).toBeInTheDocument();
    expect(screen.getByText("15th")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "/venture-studio/" })).toHaveAttribute("href", "https://ronins.co.uk/venture-studio/");
    expect(screen.getByText("10")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Perplexity" })).toBeInTheDocument();
  });

  it("names your page by its address, opening its own page on Your pages when an assistant linked to it or read it", async () => {
    // Every screen names a page by its address and opens its detail, since 16 December 2026.
    nav.pathname = "/app/generative-search/site_1/buyer-questions/question";
    nav.search = `question=${encodeURIComponent(VENTURES)}`;
    const yourPages = { rows: [{ page: "/venture-studio/", url: "https://ronins.co.uk/venture-studio/", linked: 2, engines: ["chatgpt"], read: 0, readLinked: 0 }], cut: false, beatsYou: null, seen: null };
    answer({ "sites:getMySite": SITE, "generativeBuyer:buyerQuestion": QUESTION, "generativeBuyer:buyerAnswer": OPENED, "generativePages:generativePages": yourPages });
    render(<GenerativeBuyerQuestionPage />);
    await screen.findByText("About this question");
    const page = screen.getByRole("link", { name: "/venture-studio/" });
    expect(page).toHaveAttribute("href", "/app/generative-search/site_1/your-pages/page?page=%2Fventure-studio%2F");
    expect(page.className).toContain("truncate");
  });

  it("lists every assistant a check asks: Yes or No for whether it named you, the competitors it named, and the day it was asked", async () => {
    open();
    await screen.findByText("Who named you and who didn't");
    // The assistants' rows, not the opened answer's.
    const rows = within(screen.getByRole("table")).getAllByRole("row").slice(1).filter((row) => within(row).queryAllByRole("cell").length === 4);
    const cells = rows.map((row) => within(row).getAllByRole("cell"));
    expect(cells.map(([assistant, named, , asked]) => [assistant.textContent, named.textContent, asked.textContent])).toEqual([
      ["ChatGPTChatGPT", "Yes", "2 December"],
      ["PerplexityPerplexity", "No", "2 December"],
      ["GeminiGemini", "Yes", "1 December"],
      ["ClaudeClaude", "Not asked yet", "–"],
      ["Google AI ModeGoogle AI Mode", "Not asked yet", "–"],
    ]);
    // Rival Studio, named by Perplexity and Gemini; none by ChatGPT.
    expect(cells.map((row) => row[2].querySelectorAll("[data-part='site-marks'] > *").length)).toEqual([0, 1, 1, 0, 0]);
  });

  it("opens each answer in its row, word for word with every business it named; every row starts closed", async () => {
    open();
    await screen.findByText("Who named you and who didn't");
    expect(screen.getByRole("button", { name: "Read ChatGPT's answer on 2 December" })).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByText("Founders Factory")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Read ChatGPT's answer on 2 December" }));
    expect(await screen.findByText("Founders Factory")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Read Perplexity's answer on 2 December" }));
    expect(screen.getByRole("button", { name: "Read Perplexity's answer on 2 December" })).toHaveAttribute("aria-expanded", "true");
    // An assistant not asked yet has nothing to open.
    expect(screen.queryByRole("button", { name: /Read Claude's answer/ })).toBeNull();
  });

  it("opens Ask AI assistants with the question typed in", async () => {
    open();
    fireEvent.click(await screen.findByRole("button", { name: "Ask this question" }));
    expect(nav.push).toHaveBeenCalledWith(`/app/generative-search/site_1/ask?question=${encodeURIComponent(VENTURES)}`);
  });

  it("before any answer, says it's not asked yet; written from your name, it has no search", async () => {
    const notAsked = QUESTION.byAssistant.map((row) => ({ ...row, day: null, namedYou: null }));
    const { container } = open({ ...QUESTION, kind: "NAME", from: "your name", volume: null, askedDay: null, answeredBy: [], namedBy: [], position: null, page: null, byAssistant: notAsked });
    // Once in the header, and once for each of the five assistants.
    expect(await screen.findAllByText("Not asked yet")).toHaveLength(6);
    expect(screen.getByText("Your name")).toBeInTheDocument();
    expect(within(container.querySelector<HTMLElement>("[data-part='detail-header']")!).queryByText("Named you")).toBeNull();
  });

  it("says so for words that aren't one of the website's buyer questions", async () => {
    open(null);
    expect(await screen.findAllByText("This isn't one of this website's buyer questions.")).not.toHaveLength(0);
  });
});

describe("The section's menu", () => {
  it("lists Buyer questions under Your questions after Tracked AI searches, and opens it with no questions set up", async () => {
    nav.pathname = "/app/generative-search/site_1/buyer-questions";
    answer({ "sites:getMySite": { ...SITE, counts: { ...SITE.counts, questionsSetUp: false } } });
    render(<GenerativeSiteLayout><p>The page itself</p></GenerativeSiteLayout>);
    expect(await screen.findByText("Your questions")).toBeInTheDocument();
    const links = screen.getAllByRole("link").map((link) => link.textContent);
    expect(links.indexOf("Buyer questions")).toBe(links.indexOf("Tracked AI searches") + 1);
    expect(screen.getByRole("link", { name: "Buyer questions" })).toHaveAttribute("href", "/app/generative-search/site_1/buyer-questions");
    expect(screen.getByText("The page itself")).toBeInTheDocument();
  });

  it("opens a buyer question on top of the list, as a record, with no website header or menu", async () => {
    nav.pathname = "/app/generative-search/site_1/buyer-questions/question";
    answer({ "sites:getMySite": SITE });
    render(<GenerativeSiteLayout><p>The page itself</p></GenerativeSiteLayout>);
    expect(await screen.findByText("The page itself")).toBeInTheDocument();
    expect(screen.queryByText("Your questions")).toBeNull();
  });
});
