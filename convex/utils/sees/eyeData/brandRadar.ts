/**
 * What three of Brand radar's pages hand their eye (brand-radar-generative-search-plan-2026-11-26.md, step 5): AI
 * Overview gaps, a page AI cites and one of your searches. The eye keeps only a list's first 25 rows
 * (`pageData.ts`), so each page works out its totals here, over its whole list, and hands its rows in the order its
 * rules read them. On Wolsey Hall Oxford's home page, counted from a cut list, the eye said "0 of the 25 questions" of
 * a page cited for 42 (26 November 2026). Read by the rules in `own/brandRadar.ts`.
 */

type Gap = { keyword: string; volume: number | null; position: number | null; overview: boolean; quotesYou: boolean; quotes: readonly string[] };
type GapsAnswer = { searches: number; quotedBefore: number | null; beforeDay: string | null; rows: readonly Gap[] };

/** AI Overview gaps: the searches showing one, citing you and citing others, the gaps searched most, and who it cites. */
export function gapsSeen(answer: GapsAnswer | null | undefined) {
  if (!answer || answer.rows.length === 0) return undefined;
  const withBox = answer.rows.filter((row) => row.overview);
  const others = withBox.filter((row) => !row.quotesYou);
  const cited = new Map<string, number>();
  for (const row of others) for (const host of row.quotes) cited.set(host, (cited.get(host) ?? 0) + 1);
  return {
    gaps: {
      searches: answer.searches,
      withBox: withBox.length,
      citesYou: withBox.length - others.length,
      citesOthers: others.length,
      topTenOthers: others.filter((row) => row.position !== null && row.position <= 10).length,
      othersSearched: others.reduce((sum, row) => sum + (row.volume ?? 0), 0),
      citedBefore: answer.quotedBefore,
      beforeDay: answer.beforeDay,
    },
    // The gaps searched most first, so the eye's cut keeps the biggest.
    biggestGaps: [...others].sort((left, right) => (right.volume ?? 0) - (left.volume ?? 0)).slice(0, 10)
      .map((row) => ({ name: row.keyword, volume: row.volume, place: row.position })),
    citedInstead: [...cited.entries()].sort((left, right) => right[1] - left[1] || left[0].localeCompare(right[0])).slice(0, 10)
      .map(([name, searches]) => ({ name, searches })),
  };
}

type PageAnswer = { url: string; host: string; path: string; kind: string; found: boolean; month: string | null; times: number; questions: ReadonlyArray<{ question: string; volume: number; you: number | null; yourPage: string | null }> };

/** A page AI cites: its questions and how often they're searched, those naming you, and those citing your page too. */
export function pageSeen(answer: PageAnswer | null | undefined) {
  if (!answer?.found) return undefined;
  const ranked = [...answer.questions].sort((left, right) => right.volume - left.volume);
  const notNamed = ranked.filter((row) => row.you === null);
  return {
    page: {
      name: `${answer.host}${answer.path}`, kind: answer.kind, month: answer.month, times: answer.times,
      questions: ranked.length,
      searched: ranked.reduce((sum, row) => sum + row.volume, 0),
      namedYou: ranked.length - notNamed.length,
      yourPage: ranked.filter((row) => row.yourPage !== null).length,
      notNamedSearched: notNamed.reduce((sum, row) => sum + row.volume, 0),
    },
    // The questions searched most first, so the eye's cut keeps the biggest.
    questions: ranked.slice(0, 10).map((row) => ({ name: row.question, volume: row.volume, you: row.you })),
    notNamed: notNamed.slice(0, 5).map((row) => ({ name: row.question, volume: row.volume })),
  };
}

type SearchAnswer = {
  keyword: string; found: boolean; overview: boolean; place: number | null; checked: string | null; placeBefore: number | null; checkedBefore: string | null; volume: number | null;
  cites: readonly string[]; citedBefore: readonly string[]; rivals: readonly string[];
  results: ReadonlyArray<{ position: number; domain: string; isYou: boolean }>;
};

/** One of your searches: who the AI Overview cites, your rivals among them, and Google's top 10 beside them. */
export function searchSeen(answer: SearchAnswer | null | undefined) {
  if (!answer?.found) return undefined;
  const isRival = (host: string) => answer.rivals.some((rival) => host === rival || host.endsWith(`.${rival}`));
  const topTen = answer.results.filter((row) => row.position <= 10);
  return {
    search: {
      name: answer.keyword, overview: answer.overview, place: answer.place, checked: answer.checked, placeBefore: answer.placeBefore, checkedBefore: answer.checkedBefore, volume: answer.volume,
      cites: answer.cites.length,
      rivalsCited: answer.cites.filter(isRival).length,
      citedInTopTen: answer.cites.filter((host) => topTen.some((row) => row.domain === host)).length,
      newSinceBefore: answer.citedBefore.length > 0 ? answer.cites.filter((host) => !answer.citedBefore.includes(host)).length : null,
      topTen: topTen.length,
      topTenLeftOut: topTen.filter((row) => !row.isYou && !answer.cites.includes(row.domain)).length,
    },
    cited: answer.cites.map((name) => ({ name, rival: isRival(name) ? 1 : 0 })),
    topTen: topTen.map((row) => ({ name: row.domain, place: row.position, you: row.isYou ? 1 : 0, cited: answer.cites.includes(row.domain) ? 1 : 0 })),
  };
}
