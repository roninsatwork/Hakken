import { seen, toPage, toRecord, type Seen, type SeenPhrase, type SeenStep } from "../hakkenSees";

/**
 * What Hakken sees on a website's own screens and on the Websites list
 * (docs/plans/active/discovery-detail-and-hakken-sees-plan.md §6, "Site" and
 * "Detail screens, the Websites list and Keyword research"): fixed rules over
 * each screen's own rows, most important first. Overview, Site audit and a
 * problem's pages name things in the reader's words or read figures other
 * screens share, so their screens run these rules; Your assets and Your pages
 * return theirs.
 */

type Maybe<T> = T | null;

type Point = { estimatedTraffic?: number; rankedKeywordsTotal?: number; referringDomains?: number };
type Measure = keyof Point;

/** A measure at the start of the dates and at their end: the newest point holding it, and the oldest (or the one before). */
function span(points: readonly Point[], before: Point | null, measure: Measure): { from: number; to: number } | null {
  const held = [...(before ? [before] : []), ...points].filter((point) => point[measure] !== undefined);
  return held.length > 1 ? { from: held[0][measure]!, to: held.at(-1)![measure]! } : null;
}

/** Site → Overview: what moved over the dates chosen — visits from Google, searches ranked for, websites linking. */
export function overviewSees(line: { points: readonly Point[]; before: Point | null } | undefined): Seen {
  const visits = span(line?.points ?? [], line?.before ?? null, "estimatedTraffic");
  const searches = span(line?.points ?? [], line?.before ?? null, "rankedKeywordsTotal");
  const links = span(line?.points ?? [], line?.before ?? null, "referringDomains");
  if (!visits && !searches && !links) return seen([{ code: "none" }]);
  const moved = (pair: { from: number; to: number } | null, up: string, down: string): Maybe<SeenPhrase> => {
    if (!pair || pair.to === pair.from) return null;
    return { code: pair.to > pair.from ? up : down, a: Math.abs(Math.round(pair.to - pair.from)), b: Math.round(pair.to) };
  };
  const visitsFell = visits !== null && visits.to < visits.from;
  const searchesFell = searches !== null && searches.to < searches.from;
  const says: Array<Maybe<SeenPhrase>> = [
    moved(visits, "visitsUp", "visitsDown") ?? (visits ? { code: "visitsSteady", a: Math.round(visits.to) } : null),
    moved(searches, "searchesUp", "searchesDown"),
    moved(links, "linksUp", "linksDown"),
  ];
  const steps: Array<Maybe<SeenStep>> = [
    visitsFell || searchesFell ? { code: "seeLosses", link: "newAndLostKeywords", to: toPage("keywords/new-lost") } : { code: "seeTopPages", link: "topPages", to: toPage("keywords/pages") },
    // New and lost links came off with the Backlinks trim (backlinks-trim-2026-11-30.md): fewer linking websites open
    // Referring domains, where the lost ones are marked.
    links !== null && links.to < links.from ? { code: "seeLostLinks", link: "referringDomains", to: toPage("backlinks/domains", { status: "LOST" }) } : null,
  ];
  return seen(says, steps);
}

// Your assets and Your pages came off Visibility on 30 November 2026, with their boxes (your-assets-and-pages-removal-
// 2026-11-30.md).

const SEVERITY = { ERROR: 0, WARNING: 1, NOTICE: 2 } as const;

/** Site → Site audit: the pages read and the score, and the worst problem by pages affected. */
export function auditSees(
  audit: { pagesCrawled: number; onPageScore: number | null; turnedAway: string | null; issues: ReadonlyArray<{ check: string; pages: number; severity: keyof typeof SEVERITY }> } | null,
  label: (check: string) => string,
): Seen {
  if (!audit) return seen([{ code: "notCrawled" }]);
  const worst = [...audit.issues].sort((left, right) => SEVERITY[left.severity] - SEVERITY[right.severity] || right.pages - left.pages)[0] ?? null;
  const errors = audit.issues.filter((issue) => issue.severity === "ERROR").length;
  const says: Array<Maybe<SeenPhrase>> = [
    audit.turnedAway ? { code: "turnedAway", a: audit.pagesCrawled } : audit.onPageScore !== null ? { code: "crawled", a: audit.pagesCrawled, b: audit.onPageScore } : { code: "crawledNoScore", a: audit.pagesCrawled },
    worst ? { code: "worst", text: label(worst.check), a: worst.pages } : { code: "noProblems" },
    errors > 1 ? { code: "errors", a: errors } : null,
  ];
  const steps: Array<Maybe<SeenStep>> = [
    worst ? { code: "fix", text: label(worst.check), link: "seeProblem", to: toRecord("problem", worst.check) } : null,
  ];
  return seen(says, steps);
}

/** Site audit → one problem: the pages it was found on, and the first of them to fix. */
export function problemSees(rows: ReadonlyArray<{ page: string; brokenLinks: readonly unknown[]; insecureLinks?: readonly unknown[] }>, pages: number | null, name: string): Seen {
  if (rows.length === 0) return seen([{ code: "none", text: name }]);
  const broken = rows.reduce((sum, row) => sum + row.brokenLinks.length, 0);
  const insecure = rows.reduce((sum, row) => sum + (row.insecureLinks?.length ?? 0), 0);
  const says: Array<Maybe<SeenPhrase>> = [
    { code: "pages", text: name, a: pages ?? rows.length },
    broken > 0 ? { code: "brokenLinks", a: broken } : null,
    insecure > 0 ? { code: "insecureLinks", a: insecure } : null,
  ];
  // The first page opens what the site audit found on it (site-audit-redo-plan-2026-11-30.md).
  return seen(says, [{ code: "fixFirst", text: rows[0].page || "/", link: "seePage", to: toRecord("auditPage", rows[0].page) }]);
}

/** Site audit › a page › Pages linking here: how many link to it, beside a typical page's, and the easiest of them to get to. */
export function pageLinkersSees(linkers: ReadonlyArray<{ page: string }>, page: string, typical: number | null): Seen {
  if (linkers.length === 0) return seen([{ code: "none", text: page || "/" }]);
  return seen([{ code: "links", a: linkers.length, text: page || "/" }, typical === null ? null : { code: "typical", a: typical }, { code: "easiest", text: linkers[0].page }]);
}

/**
 * Site audit → one page: how many problems the newest site audit found on it and how many are errors, its page score
 * against the typical page's, and the worst problem to fix first (site-audit-redo-plan-2026-11-30.md).
 */
export function auditPageSees(
  audit: { page: string; score: number | null; typical: { score: number | null }; problems: ReadonlyArray<{ check: string; severity: keyof typeof SEVERITY }> } | null,
  label: (check: string) => string,
  page: string,
): Seen {
  if (!audit) return seen([{ code: "notReached", text: page || "/" }]);
  if (audit.problems.length === 0) return seen([{ code: "clean" }]);
  const errors = audit.problems.filter((problem) => problem.severity === "ERROR").length;
  const worst = [...audit.problems].sort((left, right) => SEVERITY[left.severity] - SEVERITY[right.severity])[0];
  const says: Array<Maybe<SeenPhrase>> = [
    { code: "problems", a: audit.problems.length },
    errors > 0 ? { code: "errors", a: errors } : null,
    audit.score !== null && audit.typical.score !== null ? { code: "score", a: Math.round(audit.score), b: Math.round(audit.typical.score) } : null,
  ];
  return seen(says, [{ code: "fix", text: label(worst.check), link: "seeProblem", to: toRecord("problem", worst.check) }]);
}
