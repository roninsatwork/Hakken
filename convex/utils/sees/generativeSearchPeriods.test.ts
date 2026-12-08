import { describe, expect, test } from "vitest";
import { expectEyeHolds } from "@/src/test/eyeHolds";
import { readFixture } from "@/src/test/readFixture";
import { askSeen, askedSeen, businessSeen, businessesSeen, buyerQuestionSeen, buyerQuestionsSeen, trackedSeen, yourPageSeen, yourPagesSeen } from "./eyeData/generativeSearch";
import { findingWords } from "./findings";
import { pageDataFor } from "./pageData";
import { pageFindings } from "./pageFindings";
import { AI_ENGINE_NAMES } from "../../seoAiEngines";

const moreHandles = readFixture("moreHandlesVisibility");

/**
 * Generative Search's pages on every period the date menu offers (generative-search-four-pages-plan-2026-11-25.md, F7;
 * AGENTS.md, "What Hakken Sees On A Screen": "Tested on every period the date menu offers"). Each page's figures are built
 * the way the page builds them (`eyeData/generativeSearch.ts`), cut as the eye cuts them (`pageDataFor`), and read by its
 * own rules (`own/generativeSearch.ts`).
 *
 * More Handles' own figures where they're saved (`moreHandlesVisibility.json`: its share of voice and Mentions' answers),
 * and the rest written by hand in the shape of the reads' answers from More Handles' figures on dev on 25 November 2026:
 * the cards, a business's answers, its pages' links and ChatGPT's reads, a question asked, the questions tracked and asked,
 * and the searches the assistants ran. Most of these pages read each question's newest answers, so they find the same on
 * every period; Your pages counts who got the links over the dates, and Tracked questions sets Mentions' chart beside them.
 * Last 2 weeks' chart line was read on dev on 6 December 2026, and holds More Handles' AI answers of 26 November.
 */

type Row = Record<string, unknown>;
type Period = "thisWeek" | "lastWeek" | "last2Weeks" | "thisMonth" | "lastMonth" | "last3Months" | "last6Months" | "last12Months";
const PERIODS: readonly Period[] = ["thisWeek", "lastWeek", "last2Weeks", "thisMonth", "lastMonth", "last3Months", "last6Months", "last12Months"];
const HELD = moreHandles as unknown as { periods: Record<Period, Row & { series: Array<{ points: Array<{ ai: unknown[] }> }> }>; undated: Record<string, unknown> };
const UNDATED = HELD.undated as Record<string, never>;

const engine = (name: string) => (AI_ENGINE_NAMES as Record<string, string>)[name] ?? name;

/** Each finding in words, as Jev and the writer read them, with the eye held to its promises. */
function said(screen: string, data: unknown): string[] {
  expectEyeHolds(screen, data);
  const lines = pageFindings(screen, pageDataFor(data, screen)).map(findingWords);
  if (process.env.SHOW_FINDINGS) console.log(`${screen}\n  ${lines.join("\n  ")}`);
  return lines;
}

/** Never money, never a code where a name should be. */
function expectClean(lines: readonly string[]) {
  for (const line of lines) {
    expect(line, line).not.toMatch(/\$|cost|worth|spend|credit/i);
    expect(line, line).not.toMatch(/undefined|NaN|null/);
    expect(line, line).not.toMatch(/\b[0-9a-z]{32}\b/);
  }
}

/** Whether the period's dates hold one of More Handles' checks of its AI answers. */
const holdsCheck = (period: Period) => (HELD.periods[period].series[0]?.points ?? []).some((point) => point.ai.length > 0);

// The cards ChatGPT's app and Google AI Mode showed, over 19 newest answers that showed cards.
const CARDS = {
  answers: 19,
  rows: [
    { name: "More Handles", shownIn: 4, you: true },
    { name: "Handles4U", shownIn: 6, you: false },
    { name: "IronmongeryDirect", shownIn: 7, you: false },
    { name: "Screwfix", shownIn: 9, you: false },
    { name: "Hiatt", shownIn: null, you: false },
  ],
};

// Handles4U in 12 newest answers: named in 9, 5 of them without you, and shown as a card in 6.
const answer = (named: boolean, card: boolean, you: boolean) => ({ named, card, you });
const HANDLES4U = [
  ...Array.from({ length: 4 }, () => answer(true, false, true)),
  ...Array.from({ length: 5 }, () => answer(true, true, false)),
  answer(false, true, false),
  answer(false, false, true),
  answer(false, false, false),
];

// More Handles' pages AI answers linked to, and ChatGPT's reads of them.
const PAGES = [
  { page: "/door-handles.html", linked: 9, read: 7, readLinked: 0 },
  { page: "/", linked: 8, read: 8, readLinked: 3 },
  { page: "/handles/black-antique-ironmongery.html", linked: 4, read: 0, readLinked: 0 },
  { page: "/hinges.html", linked: 3, read: 0, readLinked: 0 },
  { page: "/door-knobs.html", linked: 0, read: 6, readLinked: 0 },
];

// /door-handles.html: linked by Claude 4 times, Google AI Mode 3, Perplexity 2; read by ChatGPT 7 times and never linked.
const link = (engineName: string, linked: boolean) => ({ engine: engineName, linked });
const DOOR_HANDLES = [
  ...Array.from({ length: 4 }, () => link("claude", true)),
  ...Array.from({ length: 3 }, () => link("ai_mode", true)),
  ...Array.from({ length: 2 }, () => link("perplexity", true)),
  ...Array.from({ length: 7 }, () => link("chatgpt", false)),
];
const INSTEAD = [
  { host: "handles4u.co.uk", times: 3 },
  { host: "handles4u.co.uk", times: 1 },
  { host: "ironmongerydirect.co.uk", times: 3 },
  { host: "screwfix.com", times: 2 },
];

// A question asked of four assistants: two named you, one only rivals, one neither.
const WEBSITES = [
  { websiteId: "w_you", host: "morehandles.co.uk", isYou: true },
  { websiteId: "w_h4u", host: "handles4u.co.uk", isYou: false },
  { websiteId: "w_iron", host: "ironmongerydirect.co.uk", isYou: false },
];
const ASKED = [
  { engine: "chatgpt", you: true, rivals: ["w_h4u"] },
  { engine: "claude", you: true, rivals: [] },
  { engine: "ai_mode", you: false, rivals: ["w_h4u", "w_iron"] },
  { engine: "perplexity", you: false, rivals: [] },
  { engine: "chatgpt", you: true, rivals: ["w_iron"] },
  { engine: "claude", you: false, rivals: ["w_h4u"] },
];

// The questions tracked, from Mentions' own answers: each with how many assistants answered and named you.
const TRACKED = [...new Set((UNDATED.aiMentions as Array<{ prompt: string }>).map((row) => row.prompt))].map((prompt) => {
  const rows = (UNDATED.aiMentions as Array<{ prompt: string; asked: number; named: number }>).filter((row) => row.prompt === prompt);
  return { prompt, answeredBy: rows.filter((row) => row.asked > 0).length, namedYou: rows.filter((row) => row.named > 0).length };
});
const MENTION_NAMES = { never: "Questions no assistant names you on", warned: "Answers warning against you", before: "The check before" };

// Questions asked: three named you (one not tracked), two named no one of yours.
const ASKS = [
  { prompt: "Where can I buy solid brass door handles for a Victorian house?", answered: 4, namedYou: 3, tracked: false },
  { prompt: "Which UK shop sells the best matt black door handles?", answered: 4, namedYou: 1, tracked: true },
  { prompt: "Where can I buy fire door handles that meet UK rules?", answered: 4, namedYou: 0, tracked: false },
  { prompt: "What are good cheap door handles for a rental flat?", answered: 3, namedYou: 2, tracked: true },
  { prompt: "Who sells door handles with free next day delivery in the UK?", answered: 4, namedYou: 0, tracked: false },
  { prompt: "Where can I buy cabinet knobs to match my door handles?", answered: 0, namedYou: 0, tracked: false },
];

// The searches the assistants ran, as Fan-out queries reads them: five checked on Google, one not yet.
const angle = (query: string, position: { value: number | null } | null) => ({ key: query, angle: query, query, timesSeen: 3, position, tracked: false });
const ANGLES = {
  rows: [
    angle("buy brass door knobs handles online UK", { value: null }),
    angle("buy kitchen cabinet handles online UK", { value: 37 }),
    angle("UK supplier with biggest range of door handles", { value: 4 }),
    angle("best door handles period property", { value: null }),
    angle("matt black door handles UK", { value: 8 }),
    angle("types of door handles", null),
  ],
  names: { notRanked: "Searches where you're not in Google's top 100", top10: "Searches where you're in Google's top 10" },
};

// More Handles' buyer questions, as Buyer questions reads them: what each was written from, its searches a month, and the
// assistants whose newest answer came in and named you. Nine answered, one not asked yet.
const ALL_FIVE = ["chatgpt", "claude", "gemini", "perplexity", "ai_mode"];
const buyer = (prompt: string, kind: string, volume: number | null, answeredBy: string[], namedBy: string[]) => ({ prompt, kind, volume, answeredBy, namedBy });
const BUYER = [
  buyer("Where can I buy solid brass door handles in the UK?", "SEARCH", 1900, ALL_FIVE, ["chatgpt", "claude", "perplexity"]),
  buyer("Which shop sells matt black door handles with free delivery?", "SEARCH", 2400, ALL_FIVE, []),
  buyer("What are the best fire door handles for a rental flat?", "SEARCH", 880, ALL_FIVE, ["claude"]),
  buyer("Where can I buy Victorian style door knobs?", "SEARCH", 590, ALL_FIVE, ["chatgpt", "claude"]),
  buyer("Is More Handles a good place to buy door handles?", "NAME", null, ALL_FIVE, ["chatgpt", "claude", "gemini", "perplexity", "ai_mode"]),
  buyer("Does More Handles deliver next day?", "NAME", null, ALL_FIVE, ["chatgpt", "perplexity"]),
  buyer("What do reviews say about More Handles?", "NAME", null, ALL_FIVE, ["claude"]),
  buyer("How do I choose a door handle for an internal door?", "GUIDE", null, ["chatgpt", "claude", "gemini", "perplexity"], []),
  buyer("What size of door knob do I need?", "GUIDE", null, ["chatgpt", "claude", "gemini", "perplexity"], ["claude"]),
  buyer("How do I fit a lever handle on a fire door?", "GUIDE", null, [], []),
];
const BUYER_NAMES = { named: "Questions where an assistant named you", kinds: { SEARCH: "From your keywords", NAME: "With your name", GUIDE: "From your articles" } };

describe("Generative Search's pages on More Handles' figures, every period", () => {
  for (const period of PERIODS) {
    test(`${period}: Businesses finds your share against the rival named most, and your cards against the business shown most`, () => {
      const lines = said("generativeSearch.businesses", businessesSeen(UNDATED.share, CARDS, engine));
      expectClean(lines);
      expect(lines, lines.join("\n")).toContain("morehandles.co.uk: of the mentions in AI answers 31.3%, against 20% for handles4u.co.uk.");
      expect(lines, lines.join("\n")).toContain("More Handles: AI answers that showed it as a card 4, against 9 for Screwfix.");
      expect(lines.length, lines.join("\n")).toBeGreaterThanOrEqual(4);
    });

    test(`${period}: a business finds how often it's named, how often without you, and its cards beside yours`, () => {
      const lines = said("generativeSearch.business", businessSeen({ name: "handles4u.co.uk", isYou: false, cards: 6, cardAnswers: 19 }, HANDLES4U, { name: "morehandles.co.uk", cards: 4 }));
      expectClean(lines);
      expect(lines, lines.join("\n")).toContain("handles4u.co.uk, named without you: 5 of the answers naming handles4u.co.uk, 55.6%.");
      expect(lines, lines.join("\n")).toContain("handles4u.co.uk: 9 of the newest answers, 75%.");
      expect(lines.length, lines.join("\n")).toBeGreaterThanOrEqual(3);
    });

    test(`${period}: Your pages finds who got the links over the dates, the page linked most and the page read most without a link`, () => {
      const newest = holdsCheck(period) ? { you: 17, rivals: 22, others: 41 } : null;
      const lines = said("generativeSearch.yourPages", yourPagesSeen(PAGES, { host: "morehandles.co.uk", newest }));
      expectClean(lines);
      expect(lines, lines.join("\n")).toContain("/door-handles.html: 9 of the links to your pages, 37.5%.");
      expect(lines, lines.join("\n")).toContain("/door-handles.html: 7 of ChatGPT's reads of your pages that ended without a link, 38.9%.");
      if (newest) {
        expect(lines, lines.join("\n")).toContain("morehandles.co.uk: of the links in AI answers 21.3%, against 27.5% for your tracked websites' pages.");
        expect(lines.length, lines.join("\n")).toBeGreaterThanOrEqual(4);
      } else {
        // No check in the dates: nothing is said of who got the links.
        expect(lines.some((line) => /of the links in AI answers/.test(line)), lines.join("\n")).toBe(false);
      }
    });

    test(`${period}: one of your pages finds the assistant linking to it most, ChatGPT's reads without a link, and the website linked in its place`, () => {
      const lines = said("generativeSearch.yourPage", yourPageSeen("/door-handles.html", DOOR_HANDLES, 7, 0, INSTEAD, engine, { readWithoutLink: "Read, not linked" }));
      expectClean(lines);
      expect(lines, lines.join("\n")).toContain("Read, not linked: 7 of the times ChatGPT read it, 100%.");
      expect(lines, lines.join("\n")).toContain("/door-handles.html · Claude: 4 of the links to /door-handles.html, 44.4%.");
      expect(lines, lines.join("\n")).toContain("handles4u.co.uk: 4 of the links given in place of this page, 44.4%.");
    });

    test(`${period}: a question asked finds yours against the rival named most, as a question's page does`, () => {
      const lines = said("generativeSearch.asked", askedSeen(ASKED, WEBSITES, engine, { rivalsOnly: "Named only your tracked websites", namedYou: "Named you" }));
      expectClean(lines);
      expect(lines, lines.join("\n")).toContain("Named you: 3 of the answers so far, 50%.");
      expect(lines, lines.join("\n")).toContain("Named only your tracked websites: 2 of the answers so far, 33.3%.");
      expect(lines, lines.join("\n")).toContain("morehandles.co.uk: AI answers naming it 3, against 3 for handles4u.co.uk.");
    });

    test(`${period}: Tracked questions finds Mentions' things and the tracked questions no assistant names you on`, () => {
      const line = HELD.periods[period].series[0] as never;
      const lines = said("generativeSearch.tracked", trackedSeen(UNDATED.aiMentions, line, TRACKED, 10, engine, MENTION_NAMES));
      expectClean(lines);
      const never = TRACKED.filter((row) => row.answeredBy > 0 && row.namedYou === 0).length;
      expect(lines.some((line) => line.startsWith(`Questions no assistant names you on: ${never} of the questions you track with answers`)), lines.join("\n")).toBe(true);
      expect(lines.length, lines.join("\n")).toBeGreaterThanOrEqual(holdsCheck(period) ? 3 : 2);
    });

    test(`${period}: Ask AI assistants finds the questions asked that named no one of yours, and those naming you you don't track`, () => {
      const lines = said("generativeSearch.ask", askSeen(ASKS, { notNamed: "Questions no assistant named you on", notTracked: "Questions you don't track where an assistant named you" }));
      expectClean(lines);
      expect(lines, lines.join("\n")).toContain("Questions no assistant named you on: 2 of the questions you asked with answers, 40%.");
      expect(lines, lines.join("\n")).toContain("Questions you don't track where an assistant named you: 1 of the questions you asked with answers, 20%.");
    });

    test(`${period}: Fan-out queries finds the searches where you're not in Google's top 100, and those in its top 10`, () => {
      const lines = said("generativeSearch.fanOut", ANGLES);
      expectClean(lines);
      expect(lines, lines.join("\n")).toContain("Searches where you're not in Google's top 100: 2 of the searches checked on Google, 40%.");
      expect(lines, lines.join("\n")).toContain("Searches where you're in Google's top 10: 2 of the searches checked on Google, 40%.");
    });

    test(`${period}: Buyer questions finds the questions an assistant named you on, the assistants naming you most and least, and the question searched most that named no one of yours`, () => {
      const lines = said("generativeSearch.buyerQuestions", buyerQuestionsSeen(BUYER, engine, BUYER_NAMES));
      expectClean(lines);
      expect(lines, lines.join("\n")).toContain("Questions where an assistant named you: 7 of the buyer questions with answers, 77.8%.");
      expect(lines, lines.join("\n")).toContain("Claude: 6 of the buyer questions Claude answered, 66.7%.");
      expect(lines, lines.join("\n")).toContain("Gemini: 1 of the buyer questions Gemini answered, 11.1%.");
      expect(lines, lines.join("\n")).toContain("Which shop sells matt black door handles with free delivery?: 2400 of the monthly searches behind the buyer questions no assistant named you on, 100%.");
      expect(lines, lines.join("\n")).toContain("From your keywords: 3 of those buyer questions with answers, 75%.");
      expect(lines.length, lines.join("\n")).toBeGreaterThanOrEqual(4);
    });

    test(`${period}: a buyer question finds the newest answers that named you, and the assistants that answered without naming you`, () => {
      const lines = said("generativeSearch.buyerQuestion", buyerQuestionSeen({ ...BUYER[0], position: 7, engines: ALL_FIVE }, engine, { namedYou: "Named you", notNamed: "Answered without naming you" }));
      expectClean(lines);
      expect(lines, lines.join("\n")).toContain("Named you: 3 of its newest answers, 60%.");
      expect(lines.some((line) => line.startsWith("Answered without naming you: 2 of its newest answers, 40%")), lines.join("\n")).toBe(true);
    });
  }
});
