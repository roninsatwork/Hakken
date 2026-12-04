import { aiMentionsSeen, shareSeen, type Words } from "./visibility";

/**
 * What Generative Search's pages hand their eye (generative-search-four-pages-plan-2026-11-25.md, F7, and
 * generative-search-ask-plan-2026-11-25.md): each page's own figures, built here once from the answers the page already
 * reads, so the page and the test of its rules (`convex/utils/sees/generativeSearchPeriods.test.ts`) build them the same
 * way. Every name is the reader's own, handed in by the page. Read by the rules in `own/generativeSearch.ts`.
 */

type Voice = Parameters<typeof shareSeen>[0];
type Label = (engine: string) => string;

/** Businesses: the share of voice, and the businesses the assistants showed as cards, yours marked. */
export function businessesSeen(voice: Voice, cards: { answers: number; rows: ReadonlyArray<{ name: string; shownIn: number | null; you: boolean }> }, engineLabel: Label) {
  return {
    ...shareSeen(voice, engineLabel),
    cards: { answers: cards.answers, businesses: cards.rows.filter((row) => row.shownIn !== null).map((row) => ({ name: row.name, cardShowings: row.shownIn, you: row.you ? 1 : 0 })) },
  };
}

/** A business: how often the newest answers named it, with you and without, and its cards, beside yours. */
export function businessSeen(
  business: { name: string; isYou: boolean; cards: number | null; cardAnswers: number | null },
  answers: ReadonlyArray<{ named: boolean; card: boolean; you: boolean }>,
  you: { name: string; cards: number | null },
) {
  const named = answers.filter((answer) => answer.named);
  return {
    business: {
      name: business.name,
      isYou: business.isYou ? 1 : 0,
      answers: answers.length,
      named: named.length,
      namedWithoutYou: named.filter((answer) => !answer.you).length,
      ...(business.cards !== null && business.cardAnswers !== null ? { cardShowings: business.cards, cardAnswers: business.cardAnswers } : {}),
      you: you.name,
      ...(you.cards !== null ? { youCardShowings: you.cards } : {}),
    },
  };
}

/** Your pages: each page's links and ChatGPT's reads without a link, and who got the links at the newest check. */
export function yourPagesSeen(
  pages: ReadonlyArray<{ page: string; linked: number; read: number | null; readLinked: number | null }>,
  links: { host: string; newest: { you: number; rivals: number; others: number } | null },
) {
  return {
    pages: pages.map((row) => ({
      name: row.page,
      aiLinks: row.linked,
      ...(row.read !== null && row.readLinked !== null ? { readNoLink: Math.max(0, row.read - row.readLinked) } : {}),
    })),
    // Who got the links over the dates, each a row the eye keeps: this website, its rivals' pages and other websites.
    whoGotLinks: links.newest ? [
      { name: links.host, aiLinks: links.newest.you, you: 1 },
      { name: "your tracked websites' pages", aiLinks: links.newest.rivals, you: 0, rivals: 1 },
      { name: "other websites", aiLinks: links.newest.others, you: 0 },
    ] : [],
  };
}

/** One of your pages: its links by assistant, ChatGPT's reads without a link, and the pages linked in its place. */
export function yourPageSeen(
  page: string,
  answers: ReadonlyArray<{ engine: string; linked: boolean }>,
  read: number | null,
  readLinked: number | null,
  instead: ReadonlyArray<{ host: string; times: number }>,
  engineLabel: Label,
  names: Words = {},
) {
  const engines = [...new Set(answers.map((answer) => answer.engine))].map((engine) => ({
    name: engineLabel(engine),
    aiLinks: answers.filter((answer) => answer.engine === engine && answer.linked).length,
  }));
  return {
    page: {
      name: page,
      aiLinks: answers.filter((answer) => answer.linked).length,
      ...(read !== null && readLinked !== null ? { read, readNoLink: Math.max(0, read - readLinked) } : {}),
      engines,
    },
    // By website: one website's pages linked in its place are counted together.
    names,
    instead: [...instead.reduce((byHost, row) => byHost.set(row.host, (byHost.get(row.host) ?? 0) + row.times), new Map<string, number>())]
      .map(([host, times]) => ({ name: host, linkedInstead: times })),
  };
}

/**
 * A question you asked: the answers come in so far, in Share of voice's shape as a question's page hands them, with how
 * many named you, how many only your rivals, and the rival named most.
 */
export function askedSeen(answers: ReadonlyArray<{ engine: string; you: boolean; rivals: readonly string[] }>, websites: ReadonlyArray<{ websiteId: string; host: string; isYou: boolean }>, engineLabel: Label, names: Words) {
  const you = websites.find((entry) => entry.isYou);
  const rivals = websites.filter((entry) => !entry.isYou)
    .map((entry) => ({ name: entry.host, named: answers.filter((answer) => answer.rivals.includes(entry.websiteId)).length }))
    .sort((left, right) => right.named - left.named);
  const engines = [...new Set(answers.map((answer) => answer.engine))].map((engine) => {
    const of = answers.filter((answer) => answer.engine === engine);
    return {
      engine,
      asked: of.length,
      lastDay: null,
      sites: websites.map((entry) => ({ host: entry.host, isYou: entry.isYou, named: of.filter((answer) => (entry.isYou ? answer.you : answer.rivals.includes(entry.websiteId))).length })),
    };
  });
  return {
    ...shareSeen(engines, engineLabel),
    asked: {
      answers: answers.length,
      you: you?.host ?? "",
      namedYou: answers.filter((answer) => answer.you).length,
      rivalsOnly: answers.filter((answer) => !answer.you && answer.rivals.length > 0).length,
      ...(rivals[0] && rivals[0].named > 0 ? { rival: rivals[0].name, rivalNamed: rivals[0].named } : {}),
      names,
    },
  };
}

/** Tracked questions: Mentions' figures, with how many are tracked of the most, and those no assistant names you on. */
export function trackedSeen(
  rows: Parameters<typeof aiMentionsSeen>[0],
  line: Parameters<typeof aiMentionsSeen>[1],
  tracked: ReadonlyArray<{ prompt: string; answeredBy: number; namedYou: number }>,
  limit: number,
  engineLabel: Label,
  names: Words,
) {
  const answered = tracked.filter((row) => row.answeredBy > 0);
  return {
    ...aiMentionsSeen(rows, line, engineLabel, names),
    tracked: { questions: tracked.length, limit, answered: answered.length, neverNamed: answered.filter((row) => row.namedYou === 0).length, names },
  };
}

/** Ask AI assistants: the questions asked, how many have answers, and those no assistant named you on. */
export function askSeen(rows: ReadonlyArray<{ prompt: string; answered: number; namedYou: number; tracked: boolean }>, names: Words) {
  const answered = rows.filter((row) => row.answered > 0);
  return {
    asked: {
      questions: rows.length,
      answered: answered.length,
      notNamed: answered.filter((row) => row.namedYou === 0).length,
      namedNotTracked: answered.filter((row) => row.namedYou > 0 && !row.tracked).length,
      names,
    },
    questions: rows.map((row) => ({ name: row.prompt, answered: row.answered, namedYou: row.namedYou })),
  };
}

type BuyerRow = { prompt: string; kind: string; volume: number | null; answeredBy: readonly string[]; namedBy: readonly string[] };

/**
 * Buyer questions (generative-search-buyer-questions-plan-2026-12-04.md, B5): how many of the website's buyer questions an
 * assistant named it on, of those with answers; the same by assistant and by what each question was written from; and
 * each question's searches a month and how many assistants answered and named you. Read from each question's newest
 * answers, so the page finds the same whatever the dates.
 */
export function buyerQuestionsSeen(rows: readonly BuyerRow[], engineLabel: Label, names: { named: string; kinds: Words }) {
  const answered = rows.filter((row) => row.answeredBy.length > 0);
  const tally = (of: readonly BuyerRow[]) => ({ answered: of.filter((row) => row.answeredBy.length > 0).length, namedYou: of.filter((row) => row.namedBy.length > 0).length });
  const engines = [...new Set(rows.flatMap((row) => row.answeredBy))];
  return {
    buyer: { questions: rows.length, answered: answered.length, namedYou: answered.filter((row) => row.namedBy.length > 0).length, names: { named: names.named } },
    assistants: engines.map((engine) => ({
      name: engineLabel(engine),
      answered: rows.filter((row) => row.answeredBy.includes(engine)).length,
      namedYou: rows.filter((row) => row.namedBy.includes(engine)).length,
    })),
    kinds: [...new Set(rows.map((row) => row.kind))].map((kind) => ({ name: names.kinds[kind] ?? kind, ...tally(rows.filter((row) => row.kind === kind)) })),
    questions: rows.map((row) => ({
      name: row.prompt,
      ...(row.volume !== null ? { searchVolume: row.volume } : {}),
      answered: row.answeredBy.length,
      namedYou: row.namedBy.length,
    })),
  };
}

/**
 * A buyer question's own page: which assistants answered it and which named you in their newest answers, with the
 * searches a month and your position in Google for the search it was written from, where it was.
 */
export function buyerQuestionSeen(
  question: { prompt: string; volume: number | null; position: number | null; engines: readonly string[]; answeredBy: readonly string[]; namedBy: readonly string[] },
  engineLabel: Label,
  names: Words,
) {
  return {
    question: {
      name: question.prompt,
      ...(question.volume !== null ? { searchVolume: question.volume } : {}),
      ...(question.position !== null ? { position: question.position } : {}),
      answered: question.answeredBy.length,
      namedYou: question.namedBy.length,
      names,
    },
    assistants: question.engines.filter((engine) => question.answeredBy.includes(engine)).map((engine) => ({
      name: engineLabel(engine),
      namedYou: question.namedBy.includes(engine) ? 1 : 0,
    })),
  };
}
