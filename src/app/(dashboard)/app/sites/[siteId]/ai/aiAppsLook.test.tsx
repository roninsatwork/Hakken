import { cleanup, renderWithProviders as render, screen } from "@/src/test/renderWithProviders";
import { afterEach, beforeEach, describe, it, vi } from "vitest";
import { useAction, useMutation, useQuery } from "convex/react";

import { answerQueries } from "@/src/test/siteViewFixtures";
import { expectApprovedLook } from "@/src/test/lookOutline";
import { ENGINE_SCREEN_ORDER } from "@/src/ui/components/seo/engineLabel";
import SiteAnswerPage from "./answers/answer/page";
import AiOverviewGapsPage from "../radar/gaps/page";

/**
 * Visibility's AI app screens hold to the looks Anthony approved on the canvas
 * "Discovery — local, reviews, AI apps and mentions" (docs/plans/active/
 * discovery-local-reputation-ai-plan.md, D18; design-drift-plan D4): each
 * screen, rendered with sample rows in English, reads as the outline saved
 * beside its board in docs/plans/assets/discovery-local-reputation-ai/look/.
 */

const nav = vi.hoisted(() => ({ pathname: "/app/sites/site_1/ai/businesses", search: "" }));

vi.mock("convex/react", async () => (await import("@/src/test/screenMocks")).convexReact());
vi.mock("next/navigation", () => ({
  usePathname: () => nav.pathname,
  useSearchParams: () => new URLSearchParams(nav.search),
  useRouter: () => ({ replace: vi.fn(), push: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
  useParams: () => ({ siteId: "site_1" }),
}));
vi.mock("next/link", async () => (await import("@/src/test/screenMocks")).nextLink());
vi.mock("@/src/context/SystemSettingsContext", () => ({ useSystemSettings: () => ({ platformName: "Hakken" }) }));

const PLAN = "discovery-local-reputation-ai";
const SITE = { host: "ronins.co.uk", placeLabel: "United Kingdom", counts: {} };
const ANSWER_ID = "a".repeat(32);
const PROMPT = "Who is the best web design agency in Guildford?";
const many = <T,>(count: number, make: (at: number) => T) => Array.from({ length: count }, (_, at) => make(at));

const RECORD = {
  prompt: PROMPT,
  engine: "chatgpt",
  day: "2026-10-09",
  text: "Guildford has a strong set of web design agencies. **Ronins** — clear communication.",
  sources: [{ url: "https://clutch.co/uk/web-designers/surrey", page: null }, { url: "https://ronins.co.uk/case-studies/", page: "/case-studies/" }],
  stance: "RECOMMENDED",
  names: ["Ronins"],
  searches: [],
};
const SHOWN = {
  askedAs: "APP",
  others: [
    { engine: "chatgpt", answerId: ANSWER_ID, askedAs: "APP" },
    { engine: ENGINE_SCREEN_ORDER[1], answerId: "b".repeat(32), askedAs: "APP" },
    { engine: "ai_mode", answerId: "c".repeat(32), askedAs: "PAGE" },
    { engine: "claude", answerId: "d".repeat(32), askedAs: "MODEL" },
    { engine: "perplexity", answerId: "e".repeat(32), askedAs: "MODEL" },
  ],
  named: { place: 3, of: 5 },
  businesses: [
    { name: "Brightside Digital", host: "brightsidedigital.co.uk", rating: 4.9, reviews: 212, you: false },
    { name: "Ronins", host: "ronins.co.uk", rating: 4.8, reviews: 127, you: true },
  ],
  read: [
    { url: "https://clutch.co/uk/web-designers/surrey", host: "clutch.co", yours: false, cited: true },
    { url: "https://ronins.co.uk/web-design-surrey/", host: "ronins.co.uk", yours: true, cited: false },
  ],
  searches: [{ query: "best web design agency guildford reviews", text: "best web design agency guildford reviews", position: 4, tracked: true }],
};

const GAPS = {
  searches: 40,
  quotedBefore: 7,
  rows: many(38, (at) => ({
    keyword: at === 0 ? "how much does a website cost uk" : `search ${at}`,
    volume: 2_900 - at,
    position: 1 + (at % 12),
    overview: true,
    quotesYou: at % 4 === 0,
    quotes: ["brightsidedigital.co.uk", "clutch.co"],
    yourPage: "/pricing/",
  })),
};

function answer(queries: Record<string, unknown>) {
  vi.mocked(useQuery).mockImplementation(answerQueries({ "sites:getMySite": SITE, ...queries }));
  vi.mocked(useMutation).mockImplementation((() => vi.fn(async () => null)) as never);
  vi.mocked(useAction).mockImplementation((() => vi.fn(() => new Promise(() => undefined))) as never);
}

function at(path: string, search = "") {
  nav.pathname = path;
  nav.search = search;
}

beforeEach(() => {
  vi.mocked(useQuery).mockReset();
  vi.mocked(useMutation).mockReset();
  vi.mocked(useAction).mockReset();
});
afterEach(cleanup);

describe("Visibility → AI answers' approved looks", () => {
  it("One answer, five ways", async () => {
    at("/app/sites/site_1/ai/answers/answer", `answer=${ANSWER_ID}`);
    answer({ "siteAnswers:answerRecord": RECORD, "siteAnswerShown:answerShown": SHOWN });
    const { container } = render(<SiteAnswerPage />);
    await screen.findByText("Brightside Digital");
    await expectApprovedLook(container, PLAN, "AiAnswerApp", "Visibility → AI answers → One answer, five ways");
  });

  // Businesses recommended and Read but not cited moved to Generative Search on 25 November 2026: their looks are held
  // there now (generative-search-four-pages-plan-2026-11-25.md, F6; generativeSearchLook.test.tsx).

  it("AI Overview gaps", async () => {
    at("/app/sites/site_1/radar/gaps");
    answer({ "siteAiOverviewGaps:overviewGaps": GAPS });
    const { container } = render(<AiOverviewGapsPage />);
    await screen.findByText("how much does a website cost uk", { selector: "a" });
    await expectApprovedLook(container, PLAN, "AiOverviewGaps", "Visibility → Brand radar → AI Overview gaps");
  });
});
