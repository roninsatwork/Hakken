import { reasonOf } from "./indexingReasons";
import { searchConsoleDates, type NowBefore, type ReportRow, type SeoReportBody } from "./seoReportShape";

/**
 * What the SEO Report's summary could say, as finished points (Anthony, 9 December 2026: "we have key data for the page,
 * jev can decide what's worthy for the exec summary and we pass that to the agent to write up"). Each is one thing the
 * report shows, already true and in plain words, with what to do about it where the report says. Jev scores them
 * (`seoReportJudge.ts`), the best few are kept (`pickPoints`) and the agent writes up only those.
 *
 * Until then the writer was handed about 30 loose figures, and some misled before a word was written. So a point is made
 * only when its comparison is fair:
 * - a place on a leaderboard, only among the websites measured: nec.ac.uk was "number 1" of 8 nobody had measured;
 * - the audit, only when it read enough of the website: More Handles' website's read 2 of its 3,000 pages;
 * - pages not in Google, only those with a reason to mind: most of More Handles' 2,638 are copies Google should skip;
 * - AI assistants against the check before, only when as many were asked.
 */

export type PointGroup = "conversions" | "pages" | "searches" | "google" | "ai" | "market" | "audit" | "reading";
export type ReportPoint = {
  id: string;
  group: PointGroup;
  /** What the report shows, in whole plain sentences. Shown as it stands where the agent's own words fail the checks. */
  says: string;
  /** What to do about it, where the report says where to work. */
  next?: string;
  /** The page it is about, which the agent names as people say it. */
  page?: string;
  /** Where Jev put it among those picked, 0 the highest: the summary's steps are the highest points' own. */
  rank?: number;
};

/** A problem as the audit's screen explains it, and how serious it is: 0 is the most. */
export type PointProblem = { problem: string; pages: number; explain: string; severity: number };
/** The table rows the points are made from. `reasons` counts the pages not in Google by Google's own words. */
export type PointRows = {
  pages: Array<Extract<ReportRow, { part: "pages" }>>;
  trackedPages: Array<Extract<ReportRow, { part: "trackedPages" }>>;
  quickWins: Array<Extract<ReportRow, { part: "quickWins" }>>;
  channels: Array<Extract<ReportRow, { part: "channels" }>>;
  questions: Array<Extract<ReportRow, { part: "questions" }>>;
  readPages: Array<Extract<ReportRow, { part: "readPages" }>>;
  problems: PointProblem[];
  reasons: Array<{ reason: string; pages: number }>;
};
export type PointUpdate = { title: string; startedOn: string; finishedOn: string | null; announced: boolean };

export const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** "4 November", as the summary names a day. */
export function dayWords(day: string): string {
  const date = new Date(`${day}T00:00:00Z`);
  return `${date.getUTCDate()} ${MONTHS[date.getUTCMonth()]}`;
}

/** A count under this moves by chance, so nothing is said of it going up or down. */
const ENOUGH = 20;
/** A page's Google clicks must move by this many to be named. */
const PAGE_MOVE = 10;
/** Times Google must have shown the website for a search before it's a chance worth naming. */
const SHOWN_ENOUGH = 100;
/** The fewest tracked websites a figure must be held for before a place among them means anything. */
const FEWEST_MEASURED = 3;
/** An audit that read less than this share of the pages Google sends people to says nothing about the website. */
const AUDIT_SHARE = 0.05;
/** A move under this share is "about the same". */
const SAME = 0.02;
/**
 * The most points made from any one list, its biggest first. Jev chooses among them, so this only keeps a list of
 * thousands from being sent whole.
 */
const MOST_A_LIST = 10;

const n = (value: number) => Math.round(value).toLocaleString("en-GB");
const count = (value: number, one: string, many: string) => `${n(value)} ${value === 1 ? one : many}`;
const moved = (now: number, before: number) => Math.abs(now - before) / Math.max(before, 1);
const quoted = (words: string) => `"${words.replace(/["“”]/g, "").replace(/[?.!]+$/, "")}"`;

const searchWords = (search: string) => search.toLowerCase().split(/\s+/).map((word) => word.replace(/s$/, ""));
/** Whether one search is the other with words added, or the same in the plural. */
const sameSearch = (a: string, b: string) => {
  const [short, long] = [searchWords(a), searchWords(b)].sort((left, right) => left.length - right.length);
  return short.every((word) => long.includes(word));
};

/** Audit problems whose own words an owner wouldn't follow, said for them: the problem first, then what to do. */
const PLAINER: Record<string, string> = {
  canonical_to_redirect: "These pages tell Google their main address is one that has moved. Change it to the address it moved to.",
  canonical_to_broken: "These pages tell Google their main address is a page that doesn't work. Change it to a page that loads.",
  canonical_chain: "These pages tell Google their main address is a page that names another one. Change it to the last page.",
  recursive_canonical: "These pages name each other as the main one, so Google can't tell which to show. Choose one and point the others at it.",
};

/** What to do about pages Google left out, where the reason says: the audit's own words for the same fault. */
const REASON_STEPS: Record<string, string> = {
  notFound: "Bring back each page that has gone, or send people on to the page that replaced it.",
  serverError: "Ask whoever runs the website to fix the pages that broke when Google asked for them.",
  redirectError: "Point each link that goes round in a loop at a page that loads.",
};

/** Google Analytics' own channel names in plain words. A channel not here, such as paid adverts, isn't the report's job. */
const CHANNELS: Record<string, string> = {
  "Organic Search": "search engines",
  "AI assistants": "AI assistants",
  Direct: "people who came straight to your website",
  Referral: "links on other websites",
  "Organic Social": "social media",
  Email: "emails",
};

/** A page as a point names it: its path, or the home page. */
function pageWords(page: string): string {
  const path = page.replace(/^https?:\/\/[^/]+/, "") || "/";
  return path === "/" ? "home page" : `page ${path}`;
}

/** Whether the newest audit read enough of the website to speak for it. An audit with no count kept is trusted. */
export function auditSpeaks(body: SeoReportBody): boolean {
  const read = body.siteHealth.pagesRead;
  return read === undefined || (read > 1 && read >= (body.pagesMoved.up + body.pagesMoved.down) * AUDIT_SHARE);
}

const way = (figure: NowBefore) => (figure.before === null ? null : moved(figure.now, figure.before) < SAME ? "about as many" : figure.now > figure.before ? "more" : "fewer");

/**
 * The summary's first sentences: which way the boxes beside it went, with the report's dates. Never left to choice, and
 * never the boxes' own figures (R20).
 */
export function openingOf(body: SeoReportBody): string {
  const said = ([
    [body.summary.organicVisits, "visits from search engines"],
    [body.summary.clicks, "Google clicks"],
    [body.summary.conversions, "conversions"],
  ] as const).flatMap(([figure, name]) => {
    const went = figure && way(figure);
    return went ? [{ went, words: `${went} ${name}` }] : [];
  });
  const dates = `From ${dayWords(body.dates.from)} to ${dayWords(body.dates.to)}`;
  if (said.length === 0) return `This report is for ${dayWords(body.dates.from)} to ${dayWords(body.dates.to)}.`;
  const [first, ...rest] = said;
  const then = first.went === "about as many" ? "as" : "than";
  return `${dates}, you had ${first.words} ${then} in the 30 days before.${rest.length ? ` You had ${rest.map((one) => one.words).join(" and ")}.` : ""}`;
}

/** Everything the report could say, the likeliest to matter first in each group. */
export function reportPoints(body: SeoReportBody, rows: PointRows, updates: readonly PointUpdate[]): ReportPoint[] {
  const points: ReportPoint[] = [];
  const add = (group: PointGroup, says: string, more: { next?: string; page?: string } = {}) => points.push({ id: `p${points.length + 1}`, group, says, ...more });

  if (body.leads.conversions.before !== null) {
    rows.channels
      .filter((row) => CHANNELS[row.channel] && Math.max(row.conversions, row.before) >= ENOUGH && moved(row.conversions, row.before) >= 0.1)
      .sort((a, b) => Math.abs(b.conversions - b.before) - Math.abs(a.conversions - a.before))
      .slice(0, MOST_A_LIST)
      .forEach((row) => add("conversions", `Conversions from ${CHANNELS[row.channel]} ${row.conversions > row.before ? "rose" : "fell"} to ${n(row.conversions)}, from ${n(row.before)} in the 30 days before.`));
  }

  const tracked = new Set(rows.trackedPages.map((row) => row.page));
  const onPage = (row: { page: string; clicks: number; before: number }) => {
    const name = pageWords(row.page);
    const fell = row.clicks < row.before;
    add("pages", `Your ${tracked.has(row.page) ? "tracked " : ""}${name} got ${row.clicks ? count(row.clicks, "Google click", "Google clicks") : "no Google clicks"}, ${fell ? "down" : "up"} from ${n(row.before)} in the 30 days before.`, {
      page: row.page,
      ...(fell ? { next: `Look at your ${name} to see why it lost clicks, then work on winning them back.` } : {}),
    });
  };
  const moves = [...new Map([...rows.pages, ...rows.trackedPages].map((row) => [row.page, row])).values()].filter((row) => Math.abs(row.clicks - row.before) >= PAGE_MOVE);
  moves.filter((row) => row.clicks < row.before).sort((a, b) => (b.before - b.clicks) - (a.before - a.clicks)).slice(0, MOST_A_LIST).forEach(onPage);
  moves.filter((row) => row.clicks > row.before).sort((a, b) => (b.clicks - b.before) - (a.clicks - a.before)).slice(0, MOST_A_LIST).forEach(onPage);
  if (body.pagesMoved.up + body.pagesMoved.down >= ENOUGH) {
    add("pages", `${count(body.pagesMoved.down, "page", "pages")} got fewer Google clicks than in the 30 days before, and ${n(body.pagesMoved.up)} got more.`);
  }

  if (!body.keywordsMoved.unavailable && body.keywordsMoved.won + body.keywordsMoved.lost >= ENOUGH) {
    add("searches", `In these 30 days, Google started showing you for ${count(body.keywordsMoved.won, "search", "searches")}. It stopped showing you for ${n(body.keywordsMoved.lost)}.`);
  }
  const near = body.quickWins.count;
  if (near.before !== null && Math.max(near.now, near.before) >= ENOUGH && moved(near.now, near.before) >= SAME) {
    add("searches", `You are just below Google's top three, 4th to 15th, for ${n(near.now)} searches. That is ${near.now > near.before ? "up" : "down"} from ${n(near.before)}.`);
  }
  // "door handle" beside "door handles" is the same chance twice.
  const chances: typeof rows.quickWins = [];
  for (const row of rows.quickWins) if (chances.length < MOST_A_LIST && row.shown >= SHOWN_ENOUGH && !chances.some((held) => sameSearch(held.keyword, row.keyword))) chances.push(row);
  chances.forEach((row) => {
    const search = quoted(row.keyword);
    add("searches", `Google showed you ${n(row.shown)} times for ${search}, at about number ${n(row.position)}. That brought ${row.clicks ? count(row.clicks, "click", "clicks") : "no clicks"}.`, { next: `Work on your page for ${search}, to move it towards Google's top three.` });
  });

  for (const update of updates) {
    const what = "A core update changes how Google picks the pages it shows.";
    if (update.announced) add("google", `Google announced its ${update.title} on ${dayWords(update.startedOn)}. ${what}`);
    else add("google", update.finishedOn ? `Google ran its ${update.title} from ${dayWords(update.startedOn)} to ${dayWords(update.finishedOn)}. ${what}` : `Google started its ${update.title} on ${dayWords(update.startedOn)}, and it is still going. ${what}`);
  }
  const sc = searchConsoleDates(body.dates);
  const volatility = body.volatility.flatMap((row) => (row.score !== null && row.day >= sc.from && row.day <= sc.to ? [{ day: row.day, score: row.score }] : []));
  if (volatility.length) {
    const top = volatility.reduce((best, row) => (row.score > best.score ? row : best));
    const one = (value: number) => (Math.round(value * 10) / 10).toString();
    add("google", `Your places on Google moved ${one(volatility.reduce((sum, row) => sum + row.score, 0) / volatility.length)} out of 10 on an average day. They moved most on ${dayWords(top.day)}, at ${one(top.score)}.`);
  }

  if (body.aiAnswers.questions > 0) {
    const { now, before } = body.aiAnswers.named;
    const asked = rows.questions.reduce((sum, row) => sum + row.asked, 0);
    const askedBefore = rows.questions.some((row) => row.askedBefore === null) ? null : rows.questions.reduce((sum, row) => sum + (row.askedBefore ?? 0), 0);
    // More assistants asked is more chances to be named, so a rise then proves nothing, and a fall still does.
    const fair = before !== null && askedBefore !== null && (asked === askedBefore || (asked > askedBefore && now < before) || (asked < askedBefore && now > before));
    const against = !fair ? "" : now === before ? " That is the same as the check before." : ` That is ${now > before ? "up" : "down"} from ${n(before)} at the check before.`;
    const many = body.aiAnswers.questions;
    add("ai", `At the newest check, AI assistants named you for ${now === 0 ? "none" : now === many ? "all" : n(now)} of your ${n(many)} questions.${against}`);
    rows.questions.filter((row) => row.named === 0 && row.asked > 0).slice(0, MOST_A_LIST).forEach((row) => {
      add("ai", `No AI assistant named you when asked ${quoted(row.question)}.`, { next: `Make sure a page on your website answers ${quoted(row.question)}.` });
    });
  }

  const you = body.leaderboards.find((row) => row.isYou);
  if (you) {
    for (const [pick, what] of [
      ["traffic", "estimated visits from Google"],
      ["top3", "searches in Google's top three"],
      ["aiOverview", "searches where Google's AI answer links to you"],
      ["domainRank", "strength in Google's eyes"],
    ] as const) {
      const mine = you[pick];
      const others = body.leaderboards.flatMap((row) => (!row.isYou && row[pick] !== null ? [{ host: row.host, value: row[pick] }] : []));
      if (!mine || others.length < FEWEST_MEASURED) continue;
      const above = others.filter((row) => row.value > mine).sort((a, b) => a.value - b.value);
      add("market", `You are number ${above.length + 1} of ${others.length + 1} websites for ${what}, among yours and those you track.${above.length ? ` The next one up is ${above[0].host}.` : ""}`);
    }
  }

  if (auditSpeaks(body)) {
    const score = body.siteHealth.score;
    if (score) {
      const by = score.before === null ? null : Math.round(score.now - score.before);
      const against = by === null ? "" : by === 0 ? ", the same as the audit before" : `, ${count(Math.abs(by), "point", "points")} ${by > 0 ? "higher" : "lower"} than the audit before`;
      add("audit", `Your website health score is ${n(score.now)} out of 100${against}.`);
    }
    rows.problems.filter((row) => row.pages > 1).sort((a, b) => a.severity - b.severity || b.pages - a.pages).slice(0, MOST_A_LIST).forEach((row) => {
      const [first, ...rest] = (PLAINER[row.problem] ?? row.explain).split(/(?<=[.!?])\s+/);
      // "These pages have no title." reads "The newest audit found that 4 pages have no title."
      const found = first.replace(/\bthese pages\b/i, `${n(row.pages)} pages`);
      add("audit", `The newest audit found that ${found[0].toLowerCase()}${found.slice(1)}`, rest.length ? { next: rest.join(" ") } : {});
    });
  }
  rows.reasons
    .flatMap((row) => { const reason = reasonOf(row.reason); return reason && (reason.kind === "error" || reason.kind === "notChosen") && row.pages >= PAGE_MOVE ? [{ ...row, key: reason.key, means: reason.means }] : []; })
    .sort((a, b) => b.pages - a.pages).slice(0, MOST_A_LIST)
    .forEach((row) => add("audit", row.key === "notFound" ? `${n(row.pages)} pages have gone, so Google has left them out. People who click them see an error.` : `Google has left ${n(row.pages)} pages out of its results for one reason. ${row.means}`, REASON_STEPS[row.key] ? { next: REASON_STEPS[row.key] } : {}));

  if (body.reading) {
    const broke = body.reading.broke.now;
    if (broke >= ENOUGH) add("reading", `A page broke on ${n(broke)} visits.`);
    const busiest = rows.readPages[0];
    if (busiest && busiest.visits >= SHOWN_ENOUGH) add("reading", `On average, people scrolled ${n(busiest.scroll)}% of the way down your ${pageWords(busiest.page)}. It had the most recorded visits.`, { page: busiest.page });
  }
  return points;
}

/** The most points the summary makes: about a minute's reading, with its opening and its steps. */
export const MOST_POINTS = 8;
/** Jev's levels run 0 to 3 (`decisionRegistry.ts`, "insights.report-point"). Under this a point isn't worth the owner's time. */
export const WORTHY = 1.5;
const ORDER: readonly PointGroup[] = ["conversions", "google", "pages", "searches", "ai", "market", "reading", "audit"];

/**
 * The points the summary makes, in the order it makes them: Jev's eight highest, whatever they are about. No kind of point
 * has a limit of its own: one conversions point a website left More Handles' biggest rises out (Anthony, 9 December 2026:
 * "the direction of only 1 point never came from me"). Without Jev's scores (switched off or out of reach) the first
 * point of each kind is taken, as nothing else says which matter.
 */
export function pickPoints(points: readonly ReportPoint[], scores: ReadonlyMap<string, number>): ReportPoint[] {
  const ranked = scores.size > 0
    ? points.filter((point) => (scores.get(point.id) ?? 0) >= WORTHY).sort((a, b) => scores.get(b.id)! - scores.get(a.id)!)
    : points.filter((point, at) => points.findIndex((other) => other.group === point.group) === at);
  return ranked.slice(0, MOST_POINTS).map((point, rank) => ({ ...point, rank })).sort((a, b) => ORDER.indexOf(a.group) - ORDER.indexOf(b.group));
}
