/**
 * What Brand radar's Sources, one source website and one question hand the eye, and Your pages (visibility-16-eyes, 22
 * November 2026). Built here once, so each screen, a chat app's question (`chatAppEyes/visibility.ts`) and the every-period
 * test (`convex/utils/sees/visibilityRestPeriods.test.ts`) hand the rules (`own/visibilityRadar.ts`) the same figures.
 * Brand radar reads Google's AI answers once a month, so these show the newest month, whatever the dates. A kind of
 * website is named in the screen's own words (`sites.radar.sources.kinds`), never its code.
 */

type Said = { code: string; a?: number; b?: number; c?: number; text?: string };
type Box = { says?: ReadonlyArray<Said> } | null | undefined;
const said = (box: Box, code: string) => box?.says?.find((one) => one.code === code);

/** A page's address without its website, as a row is read: "/r/webdev/comments/…". */
function pathOf(url: string): string {
  try {
    const parsed = new URL(url);
    return `${parsed.pathname}${parsed.search}` || "/";
  } catch {
    return url;
  }
}

// --- One question (`radar/question`) ---

type QuestionAnswer = {
  found: boolean; question: string; volume: number | null; month: string | null; tracked: boolean;
  named: ReadonlyArray<{ host: string; place: number | null; you: boolean }>;
  pages: ReadonlyArray<{ host: string; kind: string }>;
};

/**
 * One question: how often it's asked, who the answer names and in what place, and the pages it quotes, yours, your
 * rivals' and the rest, by the kind of website each is.
 */
export function questionSees(answer: QuestionAnswer | null | undefined, kindName: (kind: string) => string, you: string, names: { yourRivals: string }) {
  if (!answer?.found) return undefined;
  // Only the businesses the answer names: you're listed with no place when it didn't name you (`questionDetail`), and
  // counted in, the eye said "names 2 businesses … ahead of you" of an answer that never named you (nec.ac.uk's "uk
  // homeschooling", 26 November 2026).
  const named = answer.named.filter((one) => one.place !== null).sort((left, right) => (left.place ?? Infinity) - (right.place ?? Infinity));
  const kinds = new Map<string, number>();
  for (const page of answer.pages) kinds.set(page.kind, (kinds.get(page.kind) ?? 0) + 1);
  return {
    question: {
      name: answer.question, volume: answer.volume, month: answer.month, you,
      yourPlace: named.find((one) => one.you)?.place ?? null,
      businessesNamed: named.length, rivalsNamed: named.filter((one) => !one.you).length,
      quotedPages: answer.pages.length,
      yourPages: answer.pages.filter((page) => page.kind === "YOURS").length,
      rivalPages: answer.pages.filter((page) => page.kind === "RIVAL").length,
    },
    named: named.map((one) => ({ name: one.host, place: one.place, you: one.you ? 1 : 0 })),
    quotedKinds: [...kinds.entries()].map(([kind, quotedPages]) => ({ name: kindName(kind), quotedPages, yours: kind === "YOURS" ? 1 : 0, rivals: kind === "RIVAL" ? 1 : 0 })).sort((left, right) => right.quotedPages - left.quotedPages),
    quoted: answer.pages.map((page) => ({ name: page.host, kind: kindName(page.kind) })),
    names,
  };
}

// --- Sources (`radar/sources`) ---

type SourceRow = { host: string; kind: string; times: number; besideYou: number; besideRivals: number };
type SourcesAnswer = { websites: readonly SourceRow[]; yourTimes: number | null; yourPages: number | null; seen?: Box };

/**
 * Sources: every website Google's AI quotes, summed: how many appear in answers naming you, how many sit beside your
 * rivals and never beside you, the quotes by kind of website, the most quoted, those you're missing from, your rivals'
 * own sites and your own.
 */
export function sourcesSees(answer: SourcesAnswer | null | undefined, kindName: (kind: string) => string, names: { namingYou: string; neverBesideYou: string; besideRivals: string }) {
  if (!answer || answer.websites.length === 0) return undefined;
  const sorted = [...answer.websites].sort((left, right) => right.times - left.times);
  // Places to be quoted, as the box counts them: a rival's own site, or yours, is never a place to get onto.
  const missing = sorted.filter((one) => one.besideYou === 0 && one.besideRivals > 0 && one.kind !== "RIVAL" && one.kind !== "YOURS").sort((left, right) => right.besideRivals - left.besideRivals);
  const kinds = new Map<string, { quotes: number; besideYou: number; websites: number }>();
  for (const one of sorted) {
    const held = kinds.get(one.kind) ?? { quotes: 0, besideYou: 0, websites: 0 };
    held.quotes += one.times;
    held.besideYou += one.besideYou;
    held.websites += 1;
    kinds.set(one.kind, held);
  }
  const yours = sorted.find((one) => one.kind === "YOURS");
  const row = (one: SourceRow) => ({ name: one.host, kind: kindName(one.kind), quotes: one.times, besideYou: one.besideYou, besideRivals: one.besideRivals });
  const quoted = said(answer.seen, "websitesQuoted");
  return {
    sources: {
      websites: quoted?.a ?? sorted.length,
      namingYou: quoted?.b ?? sorted.filter((one) => one.besideYou > 0).length,
      neverBesideYou: said(answer.seen, "placesMissing")?.a ?? missing.length,
      quotes: sorted.reduce((sum, one) => sum + one.times, 0),
      yourQuotes: answer.yourTimes ?? yours?.times ?? 0,
      yourPages: answer.yourPages,
    },
    ...(yours ? { yours: row(yours) } : {}),
    kinds: [...kinds.entries()].map(([kind, held]) => ({ name: kindName(kind), quotes: held.quotes, besideYou: held.besideYou, websites: held.websites, rivals: kind === "RIVAL" ? 1 : 0, yours: kind === "YOURS" ? 1 : 0 })).sort((left, right) => right.quotes - left.quotes),
    mostQuoted: sorted.filter((one) => one.kind !== "YOURS").slice(0, 10).map(row),
    missing: missing.slice(0, 5).map(row),
    // Every tracked website AI answers quote, never the first 5 (Anthony, 7 December 2026: "the cap is the number of
    // tracked websites").
    rivalSites: sorted.filter((one) => one.kind === "RIVAL").map(row),
    names,
  };
}

// --- One source website (`radar/sources/website`) ---

type WebsiteAnswer = {
  host: string; kind: string; times: number; besideYou: number; besideRivals: number; namesYou: number | null; asks: number | null;
  businesses: ReadonlyArray<{ host: string; quotedBeside: number; you: boolean }>;
  pages: ReadonlyArray<{ url: string; times: number; besideYou: number; besideRivals: number }>;
  questions: ReadonlyArray<{ question: string; volume: number | null; named: ReadonlyArray<{ host: string; you: boolean }> }>;
};

/**
 * One source website: how often Google's AI quotes it beside you and beside your rivals, the businesses quoted beside it,
 * its pages that name you, its most quoted pages and the most asked questions it's quoted for.
 */
export function sourceWebsiteSees(answer: WebsiteAnswer | null | undefined, kindName: (kind: string) => string, names: { besideRivals: string; pagesNamingYou: string }) {
  if (!answer || answer.times === 0) return undefined;
  return {
    source: {
      name: answer.host, kind: kindName(answer.kind), quotes: answer.times, besideYou: answer.besideYou, besideRivals: answer.besideRivals,
      pagesNamingYou: answer.namesYou, pages: answer.pages.length, questions: answer.questions.length,
      questionsVolume: answer.questions.reduce((sum, one) => sum + (one.volume ?? 0), 0),
    },
    businesses: [...answer.businesses].sort((left, right) => right.quotedBeside - left.quotedBeside).map((one) => ({ name: one.host, quotedBeside: one.quotedBeside, you: one.you ? 1 : 0 })),
    quotedPages: [...answer.pages].sort((left, right) => right.times - left.times).slice(0, 10).map((one) => ({ name: pathOf(one.url), quotes: one.times, besideYou: one.besideYou, besideRivals: one.besideRivals })),
    questions: [...answer.questions].sort((left, right) => (right.volume ?? 0) - (left.volume ?? 0)).slice(0, 10).map((one) => ({
      name: one.question, volume: one.volume, namesYou: one.named.some((business) => business.you) ? 1 : 0, rivalsNamed: one.named.filter((business) => !business.you).length,
    })),
    names,
  };
}
