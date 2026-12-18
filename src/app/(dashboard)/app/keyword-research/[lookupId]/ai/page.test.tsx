import { act, fireEvent, renderWithProviders as render, screen, within } from "@/src/test/renderWithProviders";
import { beforeEach, describe, expect, it, vi, afterEach } from "vitest";
import { useScreenDay } from "@/src/test/realTime";
import { useAction, useMutation, useQuery } from "convex/react";

import { AI_ENGINE_KEYS, ANSWERS, OVERVIEW, SETUP, answerResearch } from "@/src/test/keywordResearchFixtures";
import LookupLayout from "../layout";
import LookupAnswersPage from "./page";
import AnswerPage from "./[engine]/page";

const nav = vi.hoisted(() => ({ params: { lookupId: "lookup_1" } as Record<string, string>, push: vi.fn() }));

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
  usePathname: () => "/app/keyword-research/lookup_1/ai",
  useSearchParams: () => new URLSearchParams(""),
  useRouter: () => ({ replace: vi.fn(), push: nav.push, back: vi.fn(), prefetch: vi.fn() }),
  useParams: () => nav.params,
}));
vi.mock("next/link", async () => (await import("@/src/test/screenMocks")).nextLink());
vi.mock("@/src/ui/components/layout/Header", () => ({ default: () => null }));
vi.mock("@/src/context/SystemSettingsContext", () => ({ useSystemSettings: () => ({ platformName: "Hakken" }) }));

async function open(answers: Partial<typeof ANSWERS> = {}, overview: Partial<typeof OVERVIEW> = {}, page = <LookupAnswersPage />) {
  const mutation = answerResearch({
    "keywordResearch:lookupOverview": { ...OVERVIEW, ...overview },
    "keywordResearch:researchSetup": SETUP,
    "keywordResearchAnswers:lookupAnswers": { ...ANSWERS, ...answers },
  });
  await act(async () => {
    render(<LookupLayout>{page}</LookupLayout>);
  });
  return mutation;
}

const card = (title: string) => screen.getByRole("heading", { name: title }).closest("section") as HTMLElement;
/** The box a label heads. */
const box = (label: string) => screen.getByText(label).closest("[data-part='figure']") as HTMLElement;
/** The platforms' table's rows, under its heading row. */
const platformRows = () => within(screen.getAllByRole("table")[0]).getAllByRole("row").slice(1);
const PERPLEXITY = AI_ENGINE_KEYS[1];

/**
 * What the AI says (board Ai1 of keyword-research-four-pages-plan-2026-12-03.md): in the keyword's header with Ask
 * again, the prompt, four boxes, a row for each AI platform opening its answer, the brands named most and the fan-out
 * queries.
 */
describe("a lookup's What the AI says", () => {
  beforeEach(() => {
    // A fixed day, the one after the fixtures' newest: the screens' calendar periods count from today (AGENTS.md, "A test whose rows carry fixed days runs on a fixed day").
    useScreenDay("2026-10-02");
    vi.mocked(useQuery).mockReset();
    vi.mocked(useMutation).mockReset();
    vi.mocked(useAction).mockReset();
    nav.params = { lookupId: "lookup_1" };
    nav.push.mockClear();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("wears the keyword's header with the day it was asked and Ask again, then the prompt", async () => {
    await open();

    expect(screen.getByRole("heading", { level: 1, name: "keywordResearch.ai.title" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "web design agency" })).toHaveAttribute("href", "/app/keyword-research/lookup_1");
    expect(screen.getByText("keywordResearch.page.volume 3600")).toBeInTheDocument();
    expect(screen.getByText(/keywordResearch\.page\.askedOn/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "keywordResearch.ai.askAgain 2" })).toBeInTheDocument();
    expect(screen.queryByRole("navigation", { name: "keywordResearch.lookup.menu" })).not.toBeInTheDocument();
    expect(within(card("keywordResearch.ai.prompt")).getByText("keywordResearch.ai.quoted Which web design agency should I use in the UK?")).toBeInTheDocument();
  });

  it("puts four one-line boxes first: AI mentions, the platforms naming a competitor, the brands named and the AI citations", async () => {
    await open();

    expect(box("keywordResearch.ai.aiMentions")).toHaveTextContent("keywordResearch.ai.ofAnswered 1 4");
    expect(box("keywordResearch.ai.aiMentions")).toHaveTextContent(`keywordResearch.ai.place aiEngines.${PERPLEXITY} 4 7`);
    expect(box("keywordResearch.ai.nameARivalShort")).toHaveTextContent("keywordResearch.ai.ofAnswered 3 4");
    // Three platforms name a competitor, joined without a comma before the and.
    expect(box("keywordResearch.ai.nameARivalShort")).toHaveTextContent(
      `keywordResearch.ai.joinAnd aiEngines.${AI_ENGINE_KEYS[0]}, aiEngines.${AI_ENGINE_KEYS[1]} aiEngines.${AI_ENGINE_KEYS[2]}`,
    );
    expect(box("keywordResearch.ai.brandsNamed")).toHaveTextContent("14");
    expect(box("keywordResearch.ai.aiCitations")).toHaveTextContent("22");
    expect(box("keywordResearch.ai.aiCitations")).toHaveTextContent("keywordResearch.ai.citedNoneYours");
  });

  it("lists the four AI platforms, a row each opening its answer, with no answer opened in the table", async () => {
    await open();

    const headings = within(screen.getAllByRole("table")[0]).getAllByRole("columnheader").map((cell) => cell.textContent);
    expect(headings).toEqual(["keywordResearch.ai.platform", "keywordResearch.ai.you", "keywordResearch.ai.named", "keywordResearch.ai.citations"]);
    const rows = platformRows();
    expect(rows.map((row) => within(row).getAllByRole("cell")[0].textContent)).toEqual([...AI_ENGINE_KEYS].sort().map((engine) => `aiEngines.${engine}`));
    const perplexity = rows.find((row) => row.textContent?.includes(`aiEngines.${PERPLEXITY}`)) as HTMLElement;
    expect(perplexity).toHaveTextContent("keywordResearch.ai.namesYouAt 4 7");
    expect(perplexity).toHaveTextContent("plugandplaydesign.co.uk, acme-agency.test, pixelfield.co.uk");
    expect(perplexity).toHaveTextContent("9");
    expect(within(perplexity).getByRole("link", { name: `aiEngines.${PERPLEXITY}` })).toHaveAttribute("href", `/app/keyword-research/lookup_1/ai/${PERPLEXITY}`);
    fireEvent.click(perplexity);
    expect(nav.push).toHaveBeenCalledWith(`/app/keyword-research/lookup_1/ai/${PERPLEXITY}`);
    expect(screen.queryByText(/Some agencies to consider/)).not.toBeInTheDocument();
    expect(screen.getByText("keywordResearch.page.costNote 2 30")).toBeInTheDocument();
  });

  it("stacks Named most and the fan-out queries under the table", async () => {
    await open();

    const named = card("keywordResearch.ai.namedMost");
    expect(within(named).getByText("keywordResearch.ai.ofAnswered 4 4")).toBeInTheDocument();
    expect(within(named).getByText("keywordResearch.ai.whoRival")).toBeInTheDocument();
    const fanOut = card("keywordResearch.ai.fanOut");
    expect(within(fanOut).getByText("keywordResearch.ai.missingTopic")).toBeInTheDocument();
    expect(within(fanOut).getByText("keywordResearch.ai.fanOutHint 1")).toBeInTheDocument();
  });

  it("asks the first time it opens, and again on Ask again", async () => {
    const mutation = await open();

    expect(mutation("openAnswers")).toHaveBeenCalledWith({ lookupId: "lookup_1" });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "keywordResearch.ai.askAgain 2" }));
    });
    expect(mutation("openAnswers")).toHaveBeenLastCalledWith({ lookupId: "lookup_1", again: true });
  });

  it("waits while the assistants are asked, and fills in by itself", async () => {
    await open({ state: "WAITING", figures: null, engines: [], question: null, askedAt: null });

    expect(screen.getByText("keywordResearch.ai.waiting")).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });

  it("says why asking failed, with Ask again", async () => {
    const mutation = await open({ state: "FAILED", problem: "NO_ANSWER" });

    const notice = screen.getByText("keywordResearch.problems.NO_ANSWER").closest("[data-part='notice']") as HTMLElement;
    await act(async () => {
      fireEvent.click(within(notice).getByRole("button", { name: "keywordResearch.ai.askAgain 2" }));
    });
    expect(mutation("openAnswers")).toHaveBeenLastCalledWith({ lookupId: "lookup_1", again: true });
  });

  it("never passes sample answers off as real", async () => {
    await open({ sample: true });
    expect(screen.getByText("keywordResearch.sample")).toBeInTheDocument();
  });

  it("asks nothing for a read-only account, which still reads the answers", async () => {
    const mutation = await open({ canAsk: false }, { canLookUp: false });

    expect(mutation("openAnswers")).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: /keywordResearch\.ai\.askAgain/ })).not.toBeInTheDocument();
    expect(platformRows()).toHaveLength(4);
  });
});

/**
 * A platform's answer (board AiAnswer): the answer word for word, the brands it names in order and the pages it cites.
 * Reading it asks nothing.
 */
describe("an AI platform's answer", () => {
  beforeEach(() => {
    useScreenDay("2026-10-02");
    vi.mocked(useQuery).mockReset();
    vi.mocked(useMutation).mockReset();
    vi.mocked(useAction).mockReset();
    nav.params = { lookupId: "lookup_1", engine: PERPLEXITY };
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("names the platform and the prompt, whether it names you, with a way back to What the AI says", async () => {
    await open({}, {}, <AnswerPage />);

    expect(screen.getByRole("heading", { level: 1, name: `keywordResearch.answer.title aiEngines.${PERPLEXITY}` })).toBeInTheDocument();
    expect(screen.getByText(`keywordResearch.answer.description aiEngines.${PERPLEXITY} Which web design agency should I use in the UK?`)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "keywordResearch.ai.title" })).toHaveAttribute("href", "/app/keyword-research/lookup_1/ai");
    expect(screen.getByText("keywordResearch.ai.namesYouAt 4 7")).toBeInTheDocument();
    expect(within(card("keywordResearch.answer.theAnswer")).getByText(/Some agencies to consider/)).toBeInTheDocument();
  });

  it("lists the brands it names in order with whose each is, and says how many are your competitors", async () => {
    await open({}, {}, <AnswerPage />);

    const brands = card("keywordResearch.answer.brands");
    const rows = within(brands).getAllByRole("row").slice(1);
    expect(rows).toHaveLength(7);
    expect(rows[3]).toHaveTextContent("4");
    expect(rows[3]).toHaveTextContent("acme-agency.test");
    expect(rows[3]).toHaveTextContent("keywordResearch.ai.whoYou");
    expect(rows[4]).toHaveTextContent("keywordResearch.ai.whoRival");
    expect(within(brands).getByText("keywordResearch.answer.brandsHint 7 keywordResearch.answer.rivalsLine 2")).toBeInTheDocument();
  });

  it("draws its links without their tracking, its [n] as links to what it cites, and those pages under it, numbered, with whose each is", async () => {
    const perplexity = {
      ...ANSWERS.engines[1],
      answer: "A shortlist: **[Apadmi](https://www.apadmi.com/?utm_source=openai)** for enterprise.[2]",
      cited: [
        { url: "https://acme-agency.test/web-design/", host: "acme-agency.test" },
        { url: "https://www.designrush.com/agency/mobile-app?utm_source=openai", host: "designrush.com" },
        { url: "https://pixelfield.co.uk/work/", host: "pixelfield.co.uk" },
      ],
    };
    await open({ engines: [ANSWERS.engines[0], perplexity, ...ANSWERS.engines.slice(2)] }, {}, <AnswerPage />);

    const answer = card("keywordResearch.answer.theAnswer");
    expect(within(answer).getByRole("link", { name: "Apadmi" })).toHaveAttribute("href", "https://www.apadmi.com/");
    expect(within(answer).getByRole("link", { name: "2" })).toHaveAttribute("href", "https://www.designrush.com/agency/mobile-app");
    const cited = card("keywordResearch.ai.aiCitations");
    const rows = within(cited).getAllByRole("row").slice(1);
    expect(rows.map((row) => within(row).getByRole("link").textContent)).toEqual(["acme-agency.test/web-design", "designrush.com/agency/mobile-app", "pixelfield.co.uk/work"]);
    expect(rows[0]).toHaveTextContent("keywordResearch.ai.whoYou");
    expect(rows[2]).toHaveTextContent("keywordResearch.ai.whoRival");
    expect(within(cited).getByText("keywordResearch.answer.citationsHint 3 keywordResearch.answer.yoursLine 1")).toBeInTheDocument();
  });

  it("says when a platform wrote nothing, and cites nothing", async () => {
    await open({ engines: [ANSWERS.engines[0], { ...ANSWERS.engines[1], answered: false, answer: "", cited: [] }, ...ANSWERS.engines.slice(2)] }, {}, <AnswerPage />);

    expect(screen.getByText(`keywordResearch.answer.noAnswer aiEngines.${PERPLEXITY}`)).toBeInTheDocument();
    expect(screen.getByText("keywordResearch.answer.citationsEmpty")).toBeInTheDocument();
  });

  it("asks nothing", async () => {
    const mutation = await open({}, {}, <AnswerPage />);
    expect(() => mutation("openAnswers")).toThrow();
  });

  it("says when no platform by that name answered", async () => {
    nav.params = { lookupId: "lookup_1", engine: "nobody" };
    await open({}, {}, <AnswerPage />);
    expect(screen.getByText("keywordResearch.answer.notFoundTitle")).toBeInTheDocument();
  });
});
