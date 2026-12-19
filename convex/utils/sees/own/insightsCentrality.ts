import { against } from "./searchConsoleShared";
import { wholeFrom } from "./wholeMoved";
import { isNumber, isRow, named, partWithFacts, rowsOf, type OwnFound, type Row } from "./shared";

/**
 * Harmonic centrality's own findings (internal-links-build-plan-2026-12-19.md, phase 7), read from what its screens hand
 * their eye (`eyeData/centrality.ts`). For a whole website or a group: the pages Google sends people to that few of its
 * own pages link to, how much of Google's clicks go to the harder half to get to, how many of the easiest get none, the
 * page linked to most, the pages none of the others link to and the pages deep down. For one page: its internal links
 * beside a typical page's, and the pages that only get there through the menu. No database here.
 */

/** How far a page's links must sit from a typical page's, as a share, before the gap is worth saying. */
const LINKS_GAP_LEAST = 0.25;
/** The pages Google sends people to that are named one by one. */
const WANTED_NAMED = 3;
/** The easiest pages a website must have before how many get no clicks is worth saying. */
const EASIEST_LEAST = 10;

const num = (value: unknown): number | null => (isNumber(value) ? value : null);
/** Starts with a capital: the panel says it as a sentence of its own, "Your typical page: 8." */
const TYPICAL = "Your typical page";

/** A page's internal links beside a typical page's; null when they're about the same. */
function linksBeside(name: string, links: number | null, typical: number | null, score: number): OwnFound | null {
  if (links === null || typical === null || Math.abs(links - typical) < Math.max(1, typical * LINKS_GAP_LEAST)) return null;
  return against("internalLinks", name, "internalLinks", links, typical, score, TYPICAL);
}

/** Insights → Harmonic Centrality, a whole website or a group. */
export function centralityFindings(data: Row): OwnFound[] {
  const pages = num(data.pagesCounted);
  if (pages === null || pages === 0) return [];
  const of = { of: `the ${pages} pages here` };
  const typical = num(data.typicalInternalLinks);
  const clicks = isRow(data.googleClicks) ? data.googleClicks : {};
  const all = num(clicks.all);
  const hard = num(clicks.harderHalf);
  const looked = num(data.easiestLookedAt);
  const quiet = num(data.easiestWithNoClicks);
  const part = (name: string, count: number | null, score: number) => (count ? partWithFacts("pages", name, "pageCount", count, pages, score, of) : null);
  /** A page Google sends people to, its internal links beside a typical page's, with its clicks and its place as facts. */
  const wanted = (row: Row, score: number): OwnFound | null => {
    const name = named(row);
    const sent = num(row.googleClicks);
    const found = name ? linksBeside(name, num(row.internalLinks), typical, score) : null;
    if (!found || sent === null) return null;
    return { ...found, facts: [...found.facts, { key: "googleClicks", value: sent, unit: "count", label: `${name}: clicks from Google in ${String(data.googleClicksMonth)}` }, { key: "centralityPlace", value: num(row.centralityPlace) ?? 0, unit: "score", label: `${name}: its place for how easy it is to get to, 1 the easiest` }] };
  };
  const hardToReach = rowsOf(data.wantedButHardToReach).slice(0, WANTED_NAMED);
  const busiest = rowsOf(data.wantedMost)[0];
  const top = rowsOf(data.mostLinked)[0];
  const found = [
    ...hardToReach.map((row, at) => wanted(row, 2.2 - at * 0.2)),
    // The page Google sends the most people to, when it isn't one of those.
    busiest && !hardToReach.some((row) => named(row) === named(busiest)) ? wanted(busiest, 1.6) : null,
    all && hard ? partWithFacts("google", "The half of your pages that are hardest to get to", "clicks", hard, all, 2 + Math.min(0.3, hard / all / 2), { of: `the clicks from Google in ${String(data.googleClicksMonth)}` }) : null,
    looked !== null && looked >= EASIEST_LEAST && quiet ? partWithFacts("easiest", "The easiest pages to get to, with no clicks from Google", "pageCount", quiet, looked, 1.5 + Math.min(0.4, quiet / looked / 2), { of: `the ${looked} easiest pages to get to` }) : null,
    top && !(busiest && named(top) === named(busiest)) ? linksBeside(named(top) ?? "", num(top.internalLinks), typical, 1.4) : null,
    part("Pages none of your other pages link to, your menu and footer left out", num(data.noInternalLinks), 1.7),
    part("Pages 4 or more clicks from your home page", num(data.fourOrMoreClicks), 1.3),
    part("Pages 2 or 3 clicks from your home page", num(data.twoOrThreeClicks), 1),
    part("Pages 1 click from your home page", num(data.oneClick), 0.9),
  ];
  return found.filter((one): one is OwnFound => one !== null && one.params.name !== "").sort((left, right) => right.score - left.score);
}

/** One page's part, on Site audit → a page and Insights → Pages → a page: `centrality` beside the page's other figures. */
export function pageCentralityFindings(data: Row): OwnFound[] {
  const own = isRow(data.centrality) ? data.centrality : null;
  const pages = num(own?.pagesCounted);
  if (!own || pages === null || typeof own.page !== "string") return [];
  const menu = num(own.pagesOnlyByMenu);
  const beside = linksBeside(own.page, num(own.internalLinks), num(own.typicalInternalLinks), 1.3);
  return [
    beside ? { ...beside, facts: [...beside.facts, { key: "centralityPlace", value: num(own.centralityPlace) ?? 0, unit: "score" as const, label: `${own.page}: its place of ${pages} for how easy it is to get to, 1 the easiest` }] } : null,
    menu !== null && menu / pages >= LINKS_GAP_LEAST ? partWithFacts("internalLinks", "Pages that only get here through your menu or footer", "pageCount", menu, pages, 0.9, { of: `your ${pages} pages` }) : null,
  ].filter((one): one is OwnFound => one !== null);
}

/** How far each of a page's own figures must sit from a typical page's before it's worth saying. A score is out of 100. */
const AUDIT_GAPS: ReadonlyArray<{ measure: string; least: (typical: number) => number; score: number }> = [
  { measure: "loadSeconds", least: (typical) => Math.max(0.2, typical * 0.25), score: 1.5 },
  { measure: "pageScore", least: () => 3, score: 1.4 },
  { measure: "wordCount", least: (typical) => typical * 0.2, score: 1.1 },
  { measure: "sizeKb", least: (typical) => typical * 0.25, score: 1 },
];
const SEVERITY_WEIGHT: Readonly<Record<string, number>> = { ERROR: 0.6, WARNING: 0.3, NOTICE: 0 };
/** Problems named one by one, the worst first. */
const PROBLEMS_NAMED = 3;

/** Site audit → a page: its figures beside a typical page's, its problems since the audit before, and the worst of them. */
export function auditPageFindings(data: Row): OwnFound[] {
  const page = typeof data.page === "string" && data.page ? data.page : "/";
  const own = isRow(data.figures) ? data.figures : {};
  const typical = isRow(data.typicalPage) ? data.typicalPage : {};
  const beside = AUDIT_GAPS.flatMap(({ measure, least, score }) => {
    const [value, usual] = [num(own[measure]), num(typical[measure])];
    return value === null || usual === null || usual <= 0 || Math.abs(value - usual) < least(usual) ? [] : [against("figures", page, measure, value, usual, score + Math.min(0.5, Math.abs(value - usual) / usual / 2), TYPICAL)];
  });
  const visits = rowsOf(data.problemCounts);
  const [before, now] = [visits.at(-2), visits.at(-1)].map((visit) => num(visit?.problems));
  const moved = before !== null && now !== null && before > 0 && before !== now
    ? [wholeFrom("problems", "pageProblems", now, before, 1.6, `the audit of ${String(visits.at(-2)?.day)}`, `the audit of ${String(visits.at(-1)?.day)}`)] : [];
  const opened = num(data.pagesAnswered);
  const problems = opened ? rowsOf(data.problems).slice(0, PROBLEMS_NAMED).flatMap((problem, at) => {
    const name = named(problem);
    const pages = num(problem.pagesWithIt);
    return name && pages ? [partWithFacts("problems", name, "pageCount", Math.min(pages, opened), opened, 1.2 + (SEVERITY_WEIGHT[String(problem.severity)] ?? 0) - at * 0.05, { of: `the ${opened} pages the site audit opened` })] : [];
  }) : [];
  return [...beside, ...moved, ...problems, ...pageCentralityFindings(data)].sort((left, right) => right.score - left.score);
}

/** Link words said here before they're worth naming. */
const WORDS_LEAST = 2;

/** Site audit → a page → Pages linking here. */
export function pageLinkersFindings(data: Row): OwnFound[] {
  const pages = num(data.linkingPages);
  if (!pages || typeof data.page !== "string") return [];
  const of = { of: `the ${pages} pages that link to ${data.page}` };
  const part = (name: string, count: number | null, score: number) => (count ? partWithFacts("linkers", name, "pageCount", count, pages, score, of) : null);
  const words = rowsOf(data.linkWords)[0];
  const said = words ? num(words.pageCount) : null;
  return [
    linksBeside(data.page, pages, num(data.typicalInternalLinks), 2),
    said !== null && said >= WORDS_LEAST ? part(`Linking with the words “${named(words!) ?? ""}”`, said, 1.8) : null,
    part("Linking from 1 click from your home page", num(data.oneClickFromHome), 1.4),
    part("Linking from the half of your pages that are hardest to get to", num(data.inHarderHalf), 1.2),
  ].filter((one): one is OwnFound => one !== null);
}
