import { cleanup, fireEvent, renderWithProviders as render, screen } from "@/src/test/renderWithProviders";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useScreenDay } from "@/src/test/realTime";
import { useAction, useMutation, useQuery } from "convex/react";

import { answerQueries } from "@/src/test/siteViewFixtures";
import { expectApprovedLook } from "@/src/test/lookOutline";
import GenerativeSearchPage from "./page";
import GenerativeMentionsPage from "./[siteId]/mentions/page";
import GenerativeShareForward from "./[siteId]/share-of-voice/page";
import GenerativeBusinessesPage from "./[siteId]/businesses/page";
import GenerativeBusinessPage from "./[siteId]/businesses/business/page";
import GenerativeYourPagesPage from "./[siteId]/your-pages/page";
import GenerativeYourPagePage from "./[siteId]/your-pages/page/page";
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
  // A search the company added itself (clients-make-their-own-changes-plan-2026-12-05.md): no assistant ran it.
  added: [{ key: `${PERIOD}::own`, prompt: PERIOD, query: "georgian door furniture", queryText: "Georgian door furniture", intent: null, tracked: true }],
  cut: null, own: true, wordings: 6, built: true, audit: null, tracking: { count: 1, limit: 200 }, assistants: ["chatgpt", "perplexity", "claude"],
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
// Each open answer also says how it treated you, your pages it linked to, and from an app, your pages it read and its
// cards (generative-search-four-pages-plan-2026-11-25.md, F5).
const OLDER_SAID = {
  text: "Some good shops:\n\n* **Handles4U** has a wide range.\n* **Screwfix** sells them too.",
  others: ["Screwfix", "Jim Lawrence"],
  stance: "RECOMMENDED",
  linked: ["/door-handles.html"],
  app: { read: ["/"], cards: ["Handles4U", "Screwfix"] },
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
    await screen.findByText("How often AI assistants name you and your tracked websites");
    await expectApprovedLook(container, PLAN, "Mentions", "Generative Search → Mentions");
  });
});

// Businesses' cards (generative-search-four-pages-plan-2026-11-25.md, F1): Handles4U shown in 3 answers, and Screwfix, which
// nobody watches, in 2.
const card = (name: string, host: string | null, shownIn: number, extra: Partial<{ you: boolean; rating: number; map: "BOX" | "BELOW" | "OFF" | "UNKNOWN"; boxSearches: number }> = {}) => ({
  name, host, you: extra.you ?? false, shownIn, rating: extra.rating ?? null, reviews: null, map: extra.map ?? "OFF", boxSearches: extra.boxSearches ?? 0,
});
const CARDS = {
  answers: 8, showingBusinesses: 5, showingYou: 1, inBoxSkipped: 0, inBoxYou: 2,
  rows: [card("More Handles", "morehandles.co.uk", 1, { you: true, rating: 4.7, map: "BOX", boxSearches: 2 }), card("Handles4U", "handles4u.co.uk", 3, { rating: 4.8 }), card("Screwfix", "screwfix.com", 2, { rating: 4.3, map: "BELOW" })],
};
const BUSINESS = {
  name: "Handles4U", host: "handles4u.co.uk", websiteId: HANDLES, isYou: false, iconUrl: null, rating: 4.8, reviews: 312, cards: 3, cardAnswers: 5,
  answers: [
    { prompt: KITCHEN, engine: "chatgpt", day: "2026-11-15", named: true, card: true, you: false },
    { prompt: BEST, engine: "perplexity", day: "2026-11-15", named: true, card: false, you: true },
  ],
};
// Your pages (F3): links from every assistant, and ChatGPT's reads.
const PAGES = {
  rows: [
    { page: "/door-handles.html", url: "https://morehandles.co.uk/door-handles.html", linked: 9, engines: ["chatgpt", "claude", "perplexity"], read: 7, readLinked: 0 },
    { page: "/", url: "https://morehandles.co.uk/", linked: 8, engines: ["chatgpt", "claude", "perplexity"], read: 8, readLinked: 3 },
    { page: "/handles.html", url: "https://morehandles.co.uk/handles.html", linked: 0, engines: [], read: 9, readLinked: 0 },
  ],
  cut: false,
  beatsYou: { host: "handles4u.co.uk", answers: 6 },
};
const LINKS = {
  engines: ["chatgpt", "perplexity"],
  steps: [{ day: "2026-10-05", lastDay: "2026-10-05" }, { day: "2026-11-15", lastDay: "2026-11-15" }],
  you: [[1, 3], [2, 1]],
  rivals: [[5, 10], [6, 9]],
  links: [[49, 100], [61, 100]],
};
const PAGE_LINKS = { engines: ["chatgpt", "perplexity"], steps: LINKS.steps, pages: [{ page: "/door-handles.html", links: [[0, 2], [0, 1]] }] };
const ONE_PAGE = {
  page: "/door-handles.html", url: "https://morehandles.co.uk/door-handles.html",
  answers: [
    { prompt: KITCHEN, engine: "perplexity", day: "2026-11-15", linked: true },
    { prompt: BEST, engine: "chatgpt", day: "2026-11-15", linked: false },
  ],
  instead: [{ url: "https://handles4u.co.uk/door-handles", host: "handles4u.co.uk", whose: "RIVAL", times: 4 }],
  read: 1,
  readLinked: 0,
  seen: { says: [], steps: [] },
};
const FOUR = "generative-search-four-pages";

describe("Businesses, as drawn on 25 November 2026", () => {
  it("its look", async () => {
    nav.pathname = "/app/generative-search/site_1/businesses";
    answer({ "sites:getMySite": SITE, "generativeSearch:generativeShare": SHARE, "generativeSearch:generativeBusinesses": CARDS });
    const { container } = render(<GenerativeBusinessesPage />);
    await screen.findByText("Your share against your tracked websites");
    await screen.findByText("Screwfix");
    await expectApprovedLook(container, FOUR, "Businesses", "Generative Search → Businesses");
  });

  it("gives your share and place, the cards showing you, and lists the businesses you don't watch yet after yours", async () => {
    nav.pathname = "/app/generative-search/site_1/businesses";
    answer({ "sites:getMySite": SITE, "generativeSearch:generativeShare": SHARE, "generativeSearch:generativeBusinesses": CARDS });
    render(<GenerativeBusinessesPage />);
    await screen.findByText("Screwfix");
    // You: 16 of 34 named over both checks; 8 of 16 on 5 October, then 8 of 18 on 15 November.
    expect(screen.getAllByText("47%").length).toBeGreaterThan(0);
    expect(screen.getByText("1st")).toBeInTheDocument();
    expect(screen.getByText("Out of 3 businesses you watch")).toBeInTheDocument();
    // Under the number the move, and the two days it's between in the box's (i) (docs/design-system/components/Figure).
    expect(screen.getByText("▼ Down from 50%")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "About Your share" })).toHaveAccessibleDescription(/Your share on 15 November, compared with 5 October\./);
    expect(screen.getByText("Out of the 5 newest answers that showed cards")).toBeInTheDocument();
    const rows = (await screen.findAllByRole("row")).map((row) => row.textContent ?? "");
    expect(rows.findIndex((text) => text.includes("More Handles"))).toBeLessThan(rows.findIndex((text) => text.includes("Screwfix")));
    expect(rows.find((text) => text.includes("Screwfix"))).toContain("Below the map box");
  });

  it("Share of voice's old address forwards to Businesses, its dates kept", async () => {
    nav.pathname = "/app/generative-search/site_1/share-of-voice";
    nav.search = "period=last3Months";
    const replace = vi.fn();
    const navigation = await import("next/navigation");
    vi.spyOn(navigation, "useRouter").mockReturnValue({ replace, push: vi.fn(), back: vi.fn(), prefetch: vi.fn() } as never);
    render(<GenerativeShareForward />);
    expect(replace).toHaveBeenCalledWith("/app/generative-search/site_1/businesses?period=last3Months");
  });
});

describe("A business, as drawn on 25 November 2026", () => {
  it("its look", async () => {
    nav.pathname = "/app/generative-search/site_1/businesses/business";
    nav.search = "business=handles4u.co.uk";
    answer({ "sites:getMySite": SITE, "generativeSearch:generativeShare": SHARE, "generativeSearch:generativeBusiness": BUSINESS });
    const { container } = render(<GenerativeBusinessPage />);
    await screen.findByText("Its share against yours");
    await expectApprovedLook(container, FOUR, "Business", "Generative Search → a business");
  });

  it("says how each answer showed it and whether it named you too", async () => {
    nav.pathname = "/app/generative-search/site_1/businesses/business";
    nav.search = "business=handles4u.co.uk";
    answer({ "sites:getMySite": SITE, "generativeSearch:generativeShare": SHARE, "generativeSearch:generativeBusiness": BUSINESS });
    render(<GenerativeBusinessPage />);
    const rows = (await screen.findAllByRole("row")).map((row) => row.textContent ?? "");
    expect(rows.find((text) => text.includes(KITCHEN))).toContain("Named, with a card");
    expect(rows.find((text) => text.includes(KITCHEN))).toContain("Didn't name you");
    expect(rows.find((text) => text.includes(BEST))).toContain("Named you");
    expect(screen.getByText("On Google, from 312 reviews")).toBeInTheDocument();
  });

  it("says so for a business no answer names or shows", async () => {
    nav.pathname = "/app/generative-search/site_1/businesses/business";
    nav.search = "business=nobody.example";
    answer({ "sites:getMySite": SITE, "generativeSearch:generativeShare": SHARE, "generativeSearch:generativeBusiness": null });
    render(<GenerativeBusinessPage />);
    expect(await screen.findByText("No AI answer names or shows that business")).toBeInTheDocument();
  });
});

describe("Your pages, as drawn on 25 November 2026", () => {
  it("its look", async () => {
    nav.pathname = "/app/generative-search/site_1/your-pages";
    answer({ "sites:getMySite": SITE, "generativePages:generativePages": PAGES, "generativePages:generativeLinks": LINKS });
    const { container } = render(<GenerativeYourPagesPage />);
    await screen.findByText("Who gets the links");
    await screen.findByText("/door-handles.html");
    await expectApprovedLook(container, FOUR, "YourPages", "Generative Search → Your pages");
  });

  it("counts the links and ChatGPT's reads, and a tick draws that page on the chart instead", async () => {
    nav.pathname = "/app/generative-search/site_1/your-pages";
    answer({ "sites:getMySite": SITE, "generativePages:generativePages": PAGES, "generativePages:generativeLinks": LINKS, "generativePages:generativePageLinks": PAGE_LINKS });
    render(<GenerativeYourPagesPage />);
    await screen.findByText("/door-handles.html");
    expect(screen.getByText("17 links from AI answers in all")).toBeInTheDocument();
    // ChatGPT read your pages 24 times and linked to them 3 times.
    expect(screen.getByText("13%")).toBeInTheDocument();
    expect(screen.getByText("ChatGPT read it 9 times and never linked to it")).toBeInTheDocument();
    // The home page by its address, "/", as every screen names a page since 16 December 2026.
    expect(screen.getByRole("checkbox", { name: "Draw / on the chart" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "/" })).toHaveAttribute("href", "/app/generative-search/site_1/your-pages/page?page=%2F");
    fireEvent.click(screen.getByRole("checkbox", { name: "Draw /door-handles.html on the chart" }));
    expect(await screen.findByText(/^The page you've ticked in the table, .+\. Higher up got more links\.$/)).toBeInTheDocument();
  });
});

describe("One of your pages, as drawn on 25 November 2026", () => {
  it("its look", async () => {
    nav.pathname = "/app/generative-search/site_1/your-pages/page";
    nav.search = "page=%2Fdoor-handles.html";
    answer({ "sites:getMySite": SITE, "generativePages:generativePage": ONE_PAGE, "generativePages:generativePageLinks": PAGE_LINKS });
    const { container } = render(<GenerativeYourPagePage />);
    await screen.findByText("Links to this page");
    await expectApprovedLook(container, FOUR, "YourPage", "Generative Search → one of your pages");
  });

  it("lists the answers that linked to it or read it, and the pages linked instead", async () => {
    nav.pathname = "/app/generative-search/site_1/your-pages/page";
    nav.search = "page=%2Fdoor-handles.html";
    answer({ "sites:getMySite": SITE, "generativePages:generativePage": ONE_PAGE, "generativePages:generativePageLinks": PAGE_LINKS });
    render(<GenerativeYourPagePage />);
    const rows = (await screen.findAllByRole("row")).map((row) => row.textContent ?? "");
    expect(rows.find((text) => text.includes(KITCHEN))).toContain("Linked");
    expect(rows.find((text) => text.includes(BEST))).toContain("Read, not linked");
    expect(screen.getByText("4 times, after ChatGPT read this page")).toBeInTheDocument();
    // ChatGPT read it once and didn't link to it: its reads, not every answer that linked.
    expect(screen.getByText("ChatGPT never linked to this page after reading it")).toBeInTheDocument();
  });

  it("names each page linked instead by its address: another website's opens on it, one of yours opens its own page here", async () => {
    // Every screen names a page by its address since 16 December 2026.
    nav.pathname = "/app/generative-search/site_1/your-pages/page";
    nav.search = "page=%2Fdoor-handles.html";
    const instead = [...ONE_PAGE.instead, { url: "https://www.morehandles.co.uk/handles.html", host: "morehandles.co.uk", whose: "YOURS", times: 2 }];
    answer({ "sites:getMySite": SITE, "generativePages:generativePage": { ...ONE_PAGE, instead }, "generativePages:generativePageLinks": PAGE_LINKS });
    render(<GenerativeYourPagePage />);
    fireEvent.change(await screen.findByRole("combobox", { name: "What the table shows" }), { target: { value: "instead" } });
    const theirs = await screen.findByRole("link", { name: "handles4u.co.uk/door-handles" });
    expect(theirs).toHaveAttribute("href", "https://handles4u.co.uk/door-handles");
    expect(theirs).toHaveAttribute("target", "_blank");
    expect(theirs.className).toContain("truncate");
    expect(screen.getByRole("link", { name: "/handles.html" })).toHaveAttribute("href", "/app/generative-search/site_1/your-pages/page?page=%2Fhandles.html");
  });
});

// Redrawn across every assistant, with the client's own add, change and delete, and approved on 5 December 2026
// (clients-make-their-own-changes-plan-2026-12-05.md; Anthony: "Yes, that's it").
describe("Fan-out queries, as approved on 5 December 2026", () => {
  it("its look", async () => {
    nav.pathname = "/app/generative-search/site_1/fan-out";
    answer({ "sites:getMySite": SITE, "siteAngles:listAngles": ANGLES });
    const { container } = render(<GenerativeFanOutPage />);
    await screen.findByText("Searches each assistant ran");
    await expectApprovedLook(container, "clients-add-their-own", "Main", "Generative Search → Fan-out queries");
  });

  it("one line a row, with how many assistants ran it, how often and when, and how many are tracked", async () => {
    nav.pathname = "/app/generative-search/site_1/fan-out";
    answer({ "sites:getMySite": SITE, "siteAngles:listAngles": ANGLES });
    render(<GenerativeFanOutPage />);
    await screen.findByText("Searches each assistant ran");
    expect(screen.getByText("Click a search to see the question behind it. You're tracking 1 search. You can track up to 200.")).toBeInTheDocument();
    const rows = (await screen.findAllByRole("row")).map((row) => row.textContent ?? "");
    expect(rows.find((text) => text.includes("buy kitchen cabinet handles online UK"))).toMatch(/1.*9.*15\/11\/26/);
    expect(rows.find((text) => text.includes("Georgian door furniture"))).toMatch(/–.*–.*–/);
    expect(rows.some((text) => /Commercial|Not checked yet/.test(text))).toBe(false);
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
    await screen.findByText("How often AI assistants name you and your tracked websites");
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

  it("puts the answers naming only rivals first, with the day first as dd/mm/yy, every one closed until it's pressed", async () => {
    open();
    await screen.findByText("Each assistant's answer at each check");
    const rows = screen.getAllByRole("row").slice(1);
    expect(rows[0]).toHaveTextContent(/^15\/10\/26Perplexity/);
    expect(screen.getAllByText("15/11/26")).toHaveLength(2);
    // Every answer starts closed (Anthony, 4 December 2026: "i dont want any accordion to be open as default").
    expect(screen.getByRole("button", { name: "Read Perplexity's answer on 15 October" })).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByText("Who else Perplexity named")).toBeNull();
    // Pressed, it opens: who else it named, then its words.
    fireEvent.click(screen.getByRole("button", { name: "Read Perplexity's answer on 15 October" }));
    expect(screen.getByRole("button", { name: "Read Perplexity's answer on 15 October" })).toHaveAttribute("aria-expanded", "true");
    expect(await screen.findByText("Who else Perplexity named")).toBeInTheDocument();
    expect(screen.getByText("Screwfix, Jim Lawrence")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Read ChatGPT's answer on 15 November" })).toHaveAttribute("aria-expanded", "false");
  });

  it("counts the answers in the three boxes, and says the assistant not asked yet", async () => {
    open();
    await screen.findByText("Competitors only");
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
