import { barePage, ownPageIndex, pageWords, type OwnPage } from "./topicOwnPages";
import { kindOfPage, thingsIn, type PageKind, type PlacedKeyword } from "./topicTeamAdvice";
import { placeWords, SMALL_WORDS, tokensOf, wordOf, wordShare } from "./topicWords";

/**
 * What What to do is about, found in code from saved figures before any agent is asked anything (Anthony, 10 December 2026; the
 * brief, the plan and the words agreed are `docs/plans/active/what-to-do-*-2026-12-10.md`). It finds:
 *
 * - **Where the business is weakest.** Its pages beside tracked websites' pages that sell the same thing, never a home page. The
 *   biggest gaps by searches a month, put in order of how little it ranks.
 * - **Its own pages that compete**: two that share near-identical searches, or have the same main heading.
 * - **The pages it hasn't got**, each the kind that ranks: a list, a guide or a page that sells.
 * - **What it's strong on**, so good pages are left alone.
 *
 * Whether two pages sell the same thing, whether the business sells it and whether its readers could become buyers can't be
 * counted. Those are `questions`, for Jev, and nothing is used until it's answered yes.
 *
 * Free of Convex functions, so the run and the tests share one copy.
 */

export type TopicPlaces = { key: string; name: string; covers: string; keywords: readonly PlacedKeyword[] };
export type FindingsInput = {
  /** The business first, then its tracked websites. */
  hosts: readonly string[];
  topics: readonly TopicPlaces[];
  own: readonly OwnPage[];
  /** The main heading of each of its pages that's been read. */
  headings: ReadonlyMap<string, string>;
  /** Its old addresses, each with the one it forwards to, so a page merged away is never asked for again. */
  forwards: ReadonlyMap<string, string>;
};

/** A page's keywords in Google's top 10, on page two, and ranked at all. */
export type Standing = { top10: number; pageTwo: number; ranked: number };
export type Backing = { keyword: string; volume: number; theirs: number; yours: number | null };
/** One page of the business's beside a tracked website's that sells the same thing. Searches here count near-identical ones once. */
export type Pair = { ours: string; theirs: string; topicKey: string; us: Standing; them: Standing; searches: number; alsoOurs: number; missing: number };
/** Something sold, with the page that does best for it. `pages`: the business's own for it, two where they compete. */
export type Subject = Pair & { pages: string[] };
export type Competing = { pages: [string, string]; topicKey: string; because: "SEARCHES" | "HEADING"; shared: number; heading: string | null };
export type MissingPage = { theirs: string; topicKey: string; kind: PageKind; top10: number; missing: number; backing: Backing; onlyOne: boolean };
export type Question = { key: string; asks: "SAME_THING" | "SOLD" | "COULD_BUY"; topicKey: string; theirs: string; ours: string | null; search: string };
/** A search with our best place and the best tracked website's. */
export type Search = { keyword: string; volume: number; page: string; yours: number; theirs: { host: string; position: number } | null };
/** `top`: the most searched keyword we're in the top 3 for. `room`: the most searched one we're past page one for and no tracked website is ahead on. */
export type TopicFindings = { key: string; name: string; us: number; best: { host: string; searches: number } | null; ahead: boolean; top: Search | null; room: Search | null; leaveAlone: Pair[]; behind: Subject[]; competing: Competing[]; missing: MissingPage[] };
export type Findings = { weakest: Subject[]; startHere: string | null; topics: TopicFindings[] };

/** Steps a topic has at most, and the weakest things named on the main page. */
export const MOST_STEPS = 3;
/** Near-identical searches two of a website's pages must share before they're said to compete. */
export const SHARED_SEARCHES = 3;
/** Two missing pages are one subject where their searches share more of their words than this. A law firm's website and a recruiter's share half. */
const ONE_SUBJECT = 0.6;
/** The share of their words two addresses must have in common to be worth asking whether they sell the same thing. */
const SAME_WORDS = 0.5;
/** A page of theirs is worth asking about where it's in the top 10 for this many searches a month that ours isn't. */
const LEAST_MISSING = 50;
/** A missing page's searches we may already be in the top 20 for, at most. */
const COVERED = 0.25;

/** Kinds of seller people swap in a search. A consultancy isn't one: "ai consultancy" and "ai agency" are different searches. */
const SELLER: Record<string, string> = { company: "agency", firm: "agency" };
/** One search however it's typed: "web development agency uk" and "website developers company" are one, so it's counted once. */
export const sameSearch = (keyword: string): string => {
  const words = tokensOf(keyword).filter((token) => !SMALL_WORDS.has(token) && token !== "uk").map(wordOf).map((word) => SELLER[word] ?? word);
  return [...new Set(words)].sort().join(" ") || keyword.toLowerCase();
};

type Row = { keyword: string; search: string; volume: number; position: number; topicKey: string };
type Page = { site: number; page: string; address: string; rows: Map<string, Row> };
const isHome = (page: string) => barePage(page) === "/";
const standing = (page: Page | undefined): Standing => {
  const at = [...page?.rows.values() ?? []].map((row) => row.position);
  return { top10: at.filter((position) => position <= 10).length, pageTwo: at.filter((position) => position > 10 && position <= 20).length, ranked: at.length };
};
const addressWords = (page: string) => pageWords((barePage(page).split("/").pop() ?? "").replaceAll("-", " "));

/** Every page that ranks, with its best place for each keyword. */
function rankedPages({ hosts, topics }: FindingsInput): Map<string, Page> {
  const pages = new Map<string, Page>();
  for (const topic of topics) for (const { keyword, volume, places } of topic.keywords) for (const { site, position, page } of places) {
    if (!hosts[site]) continue;
    const key = `${site}|${barePage(page)}`;
    const held = pages.get(key) ?? { site, page, address: `${hosts[site]}${page}`, rows: new Map<string, Row>() };
    const before = held.rows.get(keyword);
    if (!before || before.position > position) held.rows.set(keyword, { keyword, search: sameSearch(keyword), volume, position, topicKey: topic.key });
    pages.set(key, held);
  }
  return pages;
}

/** Searches by near-identical group, each with its rows. */
function bySearch(rows: Iterable<Row>): Map<string, Row[]> {
  const groups = new Map<string, Row[]>();
  for (const row of rows) groups.set(row.search, [...groups.get(row.search) ?? [], row]);
  return groups;
}
const mostSearched = (rows: readonly Row[]) => Math.max(...rows.map((row) => row.volume));

/** The key topic most of a page's keywords are in. */
function topicOfRows(rows: Iterable<Row>): string {
  const counts = new Map<string, number>();
  for (const row of rows) counts.set(row.topicKey, (counts.get(row.topicKey) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0] ?? "";
}

/**
 * The key topic a page is in: one whose name is in its address ("/ecommerce-web-development/"), then one whose owner says it covers
 * what the page sells ("web apps" is Software's), else the one its keywords are in.
 */
function topicOf(topics: readonly TopicPlaces[], page: string, rows: Iterable<Row>): string {
  const words = addressWords(page);
  const inName = topics.find((topic) => { const name = pageWords(topic.name); return name.length > 0 && name.every((word) => words.includes(word)); });
  if (inName) return inName.key;
  const named = topics.map((topic) => ({ key: topic.key, share: Math.max(...[topic.name, ...thingsIn(topic.name, topic.covers)].map((thing) => wordShare(pageWords(thing), words))) }))
    .sort((a, b) => b.share - a.share)[0];
  return named && named.share > SAME_WORDS ? named.key : topicOfRows(rows);
}

/** The searches a page is in the top 10 for and no page of ours is, and those where one of ours is too. */
function gapOf(page: Page, ours: ReadonlySet<string>): { searches: number; alsoOurs: number; missed: Map<string, number> } {
  const groups = bySearch([...page.rows.values()].filter((row) => row.position <= 10));
  const missed = new Map([...groups].filter(([, rows]) => !rows.some((row) => ours.has(row.keyword))).map(([search, rows]) => [search, mostSearched(rows)]));
  return { searches: groups.size, alsoOurs: groups.size - missed.size, missed };
}
const sum = (values: Iterable<number>) => [...values].reduce((all, value) => all + value, 0);

/** Our pages that compete: near-identical searches split between two that sell, or one main heading on two. */
function competingPages(input: FindingsInput, pages: ReadonlyMap<string, Page>, selling: ReadonlySet<string>): Competing[] {
  const out: Competing[] = [];
  const ours = [...pages.values()].filter((page) => page.site === 0 && selling.has(barePage(page.page)));
  ours.forEach((one, at) => {
    const searches = bySearch(one.rows.values());
    for (const two of ours.slice(at + 1)) {
      const shared = [...bySearch(two.rows.values()).keys()].filter((search) => searches.has(search)).length;
      if (shared < SHARED_SEARCHES) continue;
      const pair = [one, two].sort((a, b) => b.rows.size - a.rows.size || a.page.localeCompare(b.page)) as [Page, Page];
      out.push({ pages: [pair[0].page, pair[1].page], topicKey: topicOfRows([...one.rows.values(), ...two.rows.values()]), because: "SEARCHES", shared, heading: null });
    }
  });
  const headed = new Map<string, string[]>();
  for (const [page, heading] of input.headings) {
    if (!isHome(page) && !selling.has(barePage(page))) continue;
    const words = tokensOf(heading).join(" ");
    if (words) headed.set(words, [...headed.get(words) ?? [], page]);
  }
  for (const same of headed.values()) {
    const [first, second] = [...new Map(same.map((page) => [barePage(page), page])).values()].sort((a, b) => Number(isHome(a)) - Number(isHome(b)) || a.localeCompare(b));
    if (!first || !second || out.some((each) => each.pages.every((page) => [first, second].some((one) => barePage(one) === barePage(page))))) continue;
    out.push({ pages: [first, second], topicKey: topicOf(input.topics, first, pages.get(`0|${barePage(first)}`)?.rows.values() ?? []), because: "HEADING", shared: 0, heading: input.headings.get(first) ?? null });
  }
  return out;
}

/** The search that shows a missing page best: the most typed, and of those the one nearest the page's own name. */
function backingOf(page: Page, pages: ReadonlyMap<string, Page>): Backing | null {
  const named = new Set(tokensOf((barePage(page.page).split("/").pop() ?? "").replaceAll("-", " ")));
  const near = (row: Row) => tokensOf(row.keyword).filter((token) => named.has(token)).length;
  const row = [...page.rows.values()].filter((each) => each.position <= 10).sort((a, b) => b.volume - a.volume || near(b) - near(a) || a.position - b.position || a.keyword.localeCompare(b.keyword))[0];
  if (!row) return null;
  const yours = [...pages.values()].flatMap((each) => (each.site === 0 ? each.rows.get(row.keyword)?.position ?? [] : []));
  return { keyword: row.keyword, volume: row.volume, theirs: row.position, yours: yours.length ? Math.min(...yours) : null };
}

export type Candidates = { input: FindingsInput; pages: Map<string, Page>; selling: Set<string>; pairs: Pair[]; competing: Competing[]; missing: MissingPage[]; questions: Question[] };
const sameKey = (ours: string, theirs: string) => `same|${barePage(ours)}|${barePage(theirs)}`;
const missingKey = (theirs: string) => `missing|${barePage(theirs)}`;

/** Everything the figures show, with the questions that can't be answered by counting. */
export function candidatesFrom(input: FindingsInput): Candidates {
  const pages = rankedPages(input);
  const moved = new Map([...input.forwards].map(([from, to]) => [barePage(from), barePage(to)]));
  const landing = (page: string) => { let at = barePage(page); for (let hop = 0; hop < 5 && moved.has(at); hop += 1) at = moved.get(at) as string; return at; };
  // Pages that sell, each by the words of its address and of every old address that forwards to it.
  const index = ownPageIndex(input.own.filter((page) => !moved.has(barePage(page.page))));
  const sells = index.pages.filter((each) => each.range && kindOfPage(each.page.page) === "SERVICE").map((each) => each.page.page);
  const names = new Map(sells.map((page) => [barePage(page), { page, names: [addressWords(page)] }]));
  for (const from of moved.keys()) names.get(landing(from))?.names.push(addressWords(from));
  const selling = new Set(names.keys());
  const ours = new Set([...pages.values()].filter((page) => page.site === 0).flatMap((page) => [...page.rows.values()].filter((row) => row.position <= 10).map((row) => row.keyword)));
  const shown = new Set([...pages.values()].filter((page) => page.site === 0).flatMap((page) => [...page.rows.values()].filter((row) => row.position <= 20).map((row) => row.keyword)));
  // What every page of ours is about, articles and all, so one that's there is never asked for.
  const about = input.own.flatMap((page) => [addressWords(page.page), pageWords((page.title ?? "").split(/\s[|–—-]\s/)[0] ?? "")]).filter((words) => words.length > 0);

  const pairs: Pair[] = [];
  const missing: MissingPage[] = [];
  const questions: Question[] = [];
  for (const page of pages.values()) {
    if (page.site === 0 || isHome(page.page)) continue;
    const backing = backingOf(page, pages);
    if (!backing) continue;
    const gap = gapOf(page, ours);
    const kind = kindOfPage(page.page);
    const total = sum(gap.missed.values());
    const words = addressWords(page.page);
    if (kind === "SERVICE") {
      const all = [...names.values()].map((own) => ({ page: own.page, share: Math.max(...own.names.map((name) => wordShare(name, words))), both: [...pages.get(`0|${barePage(own.page)}`)?.rows.keys() ?? []].filter((keyword) => page.rows.has(keyword)).length }))
        .sort((a, b) => b.share - a.share || b.both - a.both || a.page.localeCompare(b.page));
      // The nearest by name, and the one Google shows for the most of the same keywords: "/design-agency-london/" is a UX agency's page.
      const shared = [...all].sort((a, b) => b.both - a.both || b.share - a.share || a.page.localeCompare(b.page))[0];
      const near = new Set([...all.slice(0, 1).filter((own) => own.share >= SAME_WORDS), ...(shared && shared.both >= SHARED_SEARCHES ? [shared] : [])].map((own) => own.page));
      for (const own of near) {
        const topicKey = topicOf(input.topics, own, page.rows.values());
        pairs.push({ ours: own, theirs: page.address, topicKey, us: standing(pages.get(`0|${barePage(own)}`)), them: standing(page), searches: gap.searches, alsoOurs: gap.alsoOurs, missing: total });
        questions.push({ key: sameKey(own, page.address), asks: "SAME_THING", topicKey, theirs: page.address, ours: own, search: backing.keyword });
      }
      if (near.size) continue;
    }
    const rows = [...page.rows.values()].filter((row) => row.position <= 10);
    const search = pageWords(backing.keyword);
    const held = about.some((own) => wordShare(own, search) === 1 || (words.length > 1 && wordShare(own, words) === 1));
    if (total < LEAST_MISSING || held || rows.filter((row) => shown.has(row.keyword)).length > rows.length * COVERED) continue;
    const topicKey = topicOfRows(page.rows.values());
    const others = [...pages.values()].some((each) => each.site !== 0 && each.address !== page.address && kindOfPage(each.page) === kind && (each.rows.get(backing.keyword)?.position ?? 99) <= 10);
    missing.push({ theirs: page.address, topicKey, kind, top10: rows.length, missing: total, backing, onlyOne: !others });
    questions.push({ key: missingKey(page.address), asks: kind === "SERVICE" ? "SOLD" : "COULD_BUY", topicKey, theirs: page.address, ours: null, search: backing.keyword });
  }
  return { input, pages, selling, pairs, competing: competingPages(input, pages, selling), missing, questions };
}

/** The pairs that sell the same thing. A page of theirs is beside one of ours: the nearest by name, then the one that shares its keywords. */
function pairsThatHold(pairs: readonly Pair[], ok: (key: string) => boolean): Pair[] {
  const held = new Map<string, Pair>();
  for (const pair of pairs) if (!held.has(pair.theirs) && ok(sameKey(pair.ours, pair.theirs))) held.set(pair.theirs, pair);
  return [...held.values()];
}

/** The things sold where a tracked website does better, the biggest gap first. Two of our pages that compete are one thing, and a search counts towards one thing. */
function subjectsFrom({ competing, pages, input }: Candidates, pairs: readonly Pair[]): Subject[] {
  const group = new Map<string, string>();
  for (const { pages: [one, two], because } of competing) if (because === "SEARCHES") group.set(barePage(two), group.get(barePage(one)) ?? barePage(one));
  const ours = new Set([...pages.values()].filter((page) => page.site === 0).flatMap((page) => [...page.rows.values()].filter((row) => row.position <= 10).map((row) => row.keyword)));
  const byThing = new Map<string, Pair[]>();
  for (const pair of pairs) {
    if (pair.us.top10 >= pair.them.top10) continue;
    const key = group.get(barePage(pair.ours)) ?? barePage(pair.ours);
    byThing.set(key, [...byThing.get(key) ?? [], pair]);
  }
  const things = [...byThing.values()].map((held) => {
    const best = [...held].sort((a, b) => b.them.top10 - a.them.top10 || b.missing - a.missing || a.theirs.localeCompare(b.theirs))[0] as Pair;
    return { ...best, pages: [...new Set(held.map((pair) => pair.ours))].sort((a, b) => Number(b === best.ours) - Number(a === best.ours) || a.localeCompare(b)) };
  }).sort((a, b) => b.missing - a.missing || a.ours.localeCompare(b.ours));
  const counted = new Set<string>();
  return things.map((thing) => {
    const [host, ...rest] = thing.theirs.split("/");
    const { missed } = gapOf(pages.get(`${input.hosts.indexOf(host as string)}|${barePage(`/${rest.join("/")}`)}`) as Page, ours);
    const left = [...missed].filter(([search]) => !counted.has(search));
    for (const [search] of left) counted.add(search);
    return { ...thing, missing: sum(left.map(([, volume]) => volume)) };
  }).sort((a, b) => b.missing - a.missing || a.ours.localeCompare(b.ours));
}

/** How many different searches each website is in the top 10 for in a topic. */
function strengthIn(topic: TopicPlaces, hosts: readonly string[]): { us: number; best: { host: string; searches: number } | null } {
  const held = hosts.map(() => new Set<string>());
  for (const { keyword, places } of topic.keywords) for (const { site, position } of places) if (position <= 10) held[site]?.add(sameSearch(keyword));
  const best = hosts.map((host, site) => ({ host, searches: held[site]?.size ?? 0 })).slice(1).sort((a, b) => b.searches - a.searches || a.host.localeCompare(b.host))[0];
  return { us: held[0]?.size ?? 0, best: best?.searches ? best : null };
}

/**
 * The topic's keywords one of our pages that sells ranks for, the most searched first. Each names its page outright: every word
 * of the page's address is in it, place names aside. So "ai consultancy" is the AI consultancy page's search and "consulting ai" isn't,
 * and a search Google sends there by chance ("ins development") is never shown as the page's.
 */
function searchesIn(topic: TopicPlaces, hosts: readonly string[], mine: (page: string) => boolean): Search[] {
  const places = placeWords(topic.keywords.map((row) => row.keyword));
  const names = (keyword: string, page: string) => {
    const words = new Set(tokensOf(keyword).map(wordOf).map((word) => SELLER[word] ?? word));
    const wanted = tokensOf((barePage(page).split("/").pop() ?? "").replaceAll("-", " ")).filter((token) => !SMALL_WORDS.has(token)).map(wordOf).map((word) => SELLER[word] ?? word).filter((word) => !places.has(word));
    return wanted.length > 0 && wanted.every((word) => words.has(word));
  };
  return topic.keywords.flatMap(({ keyword, volume, places: at }) => {
    const [ours, theirs] = [at.filter((place) => place.site === 0 && mine(place.page) && names(keyword, place.page)), at.filter((place) => place.site !== 0)].map((list) => [...list].sort((a, b) => a.position - b.position)[0]);
    return ours ? [{ keyword, volume, page: ours.page, yours: ours.position, theirs: theirs ? { host: hosts[theirs.site] ?? "", position: theirs.position } : null }] : [];
  }).sort((a, b) => b.volume - a.volume || a.yours - b.yours || a.keyword.localeCompare(b.keyword));
}

/** What to do is about this, once the questions are answered. One with no answer is a no. */
export function findingsFrom(candidates: Candidates, answers: ReadonlyMap<string, boolean>): Findings {
  const { input, competing, missing } = candidates;
  const ok = (key: string) => answers.get(key) === true;
  const pairs = pairsThatHold(candidates.pairs, ok);
  const subjects = subjectsFrom(candidates, pairs);
  // The three biggest gaps, then the one we rank least for first.
  const share = (subject: Subject) => subject.alsoOurs / Math.max(subject.searches, 1);
  const weakest = subjects.slice(0, MOST_STEPS).sort((a, b) => share(a) - share(b) || b.missing - a.missing);
  // All three are pages that sell, so it's the one with the most keywords nearly on page one. None where nothing is close.
  const near = [...weakest].sort((a, b) => b.us.pageTwo - a.us.pageTwo)[0];
  const topics = input.topics.map((topic) => {
    const { us, best } = strengthIn(topic, input.hosts);
    // Only pages in this topic: the web apps page ranks for some app searches, but it's Software's.
    const searches = searchesIn(topic, input.hosts, (page) => candidates.selling.has(barePage(page)) && topicOf(input.topics, page, candidates.pages.get(`0|${barePage(page)}`)?.rows.values() ?? []) === topic.key);
    const split = competing.filter((each) => each.topicKey === topic.key);
    const pages: MissingPage[] = [];
    for (const page of missing.filter((each) => each.topicKey === topic.key && ok(missingKey(each.theirs))).sort((a, b) => b.missing - a.missing || a.theirs.localeCompare(b.theirs))) {
      if (pages.some((held) => wordShare(pageWords(held.backing.keyword), pageWords(page.backing.keyword)) > ONE_SUBJECT)) continue;
      pages.push(page);
    }
    // Beside the best page of theirs for the same thing only.
    const beside = new Map<string, Pair>();
    for (const pair of pairs) if (pair.topicKey === topic.key && (beside.get(pair.ours)?.them.top10 ?? -1) < pair.them.top10) beside.set(pair.ours, pair);
    return {
      key: topic.key, name: topic.name, us, best, ahead: us > (best?.searches ?? 0),
      top: searches.find((each) => each.yours <= 3) ?? null,
      room: searches.find((each) => each.yours > 10 && (!each.theirs || each.theirs.position > each.yours)) ?? null,
      leaveAlone: [...beside.values()].filter((pair) => pair.us.ranked > 0 && (pair.us.top10 >= pair.them.top10 || pair.us.ranked >= pair.them.ranked)),
      behind: subjects.filter((subject) => subject.topicKey === topic.key && subject.us.ranked < subject.them.ranked),
      competing: split, missing: pages.slice(0, Math.max(0, MOST_STEPS - split.length)),
    };
  });
  return { weakest, startHere: near?.us.pageTwo ? near.ours : null, topics };
}
