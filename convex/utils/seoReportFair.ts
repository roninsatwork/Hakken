import type { NowBefore, SeoReportBody } from "./seoReportShape";
import { TURNED_AWAY_PAGES } from "./turnedAway";

/**
 * Which of the SEO Report's figures may be shown and compared (9 December 2026). The report's page, its eye and the points its
 * summary is made from all ask here, so none of them says what another won't:
 * - an audit that read too little of the website gives no score: More Handles' website's read 2 of 3,000 pages and said 50;
 * - AI answers aren't set against a check with fewer of them, unless the figure fell all the same;
 * - a website is given no place on a leaderboard where no other was measured: nec.ac.uk was number 1 of 1.
 * No database here.
 */

type Health = SeoReportBody["siteHealth"];
/** The parts read here. The eye hands a saved report as plain data, so any of them may be missing. */
type Parts = Partial<Pick<SeoReportBody, "summary" | "siteHealth" | "pagesMoved" | "aiAnswers">>;

/** An audit that read less than this share of the pages that gained or lost Google clicks says nothing about the website. */
const AUDIT_SHARE = 0.05;

/** Whether an audit that read this many pages speaks for the website. One with no count kept is trusted. */
function readEnough(body: Parts, pagesRead: number | undefined): boolean {
  const known = (body.pagesMoved?.up ?? 0) + (body.pagesMoved?.down ?? 0);
  return pagesRead === undefined || (pagesRead > TURNED_AWAY_PAGES && pagesRead >= known * AUDIT_SHARE);
}

/** Whether the newest audit read enough of the website to speak for it. */
export const auditSpeaks = (body: Parts): boolean => readEnough(body, body.siteHealth?.pagesRead);

/** Site health as it may be shown: no score from an audit that read too little, and none set against one that did. */
export function fairHealth(body: Parts): { speaks: boolean; score: NowBefore | null; beforeThin: boolean; audits: Health["audits"] } {
  const health = body.siteHealth;
  const speaks = auditSpeaks(body);
  const beforeThin = !readEnough(body, health?.beforePagesRead);
  const score = speaks && health?.score ? { now: health.score.now, before: beforeThin ? null : health.score.before } : null;
  // A bar only for an audit that read enough. Reports written before 9 December 2026 kept no count for each audit: theirs are
  // trusted only when the newest one is.
  const audits = (health?.audits ?? []).filter((audit) => (audit.pagesRead === undefined ? speaks : readEnough(body, audit.pagesRead)));
  return { speaks, score, beforeThin, audits };
}

/** An AI figure as it may be shown, and which check had too few answers where that is why it isn't compared. */
export type FairAi = { figure: NowBefore | null; thin: "now" | "before" | null };

/** More answers is more chances to be named, so a rise then proves nothing, and a fall still does. */
function fairAi(figure: NowBefore | null, answers: NowBefore | null): FairAi {
  if (!figure || figure.before === null || !answers || answers.before === null) return { figure, thin: null };
  const unfair = answers.now > answers.before ? figure.now >= figure.before : answers.now < answers.before && figure.now <= figure.before;
  return unfair ? { figure: { now: figure.now, before: null }, thin: answers.now > answers.before ? "before" : "now" } : { figure, thin: null };
}

/** The answers at the last two checks. Reports written before 10 December 2026 kept only which assistants gave them. */
function checkAnswers(body: Parts): NowBefore | null {
  const [before, now] = (body.aiAnswers?.checks ?? []).slice(-2);
  if (!before || !now) return null;
  const counted = [...before.engines, ...now.engines].every((entry) => entry.asked !== undefined);
  const answers = (check: typeof now) => (counted ? check.engines.reduce((sum, entry) => sum + (entry.asked ?? 0), 0) : check.engines.length);
  return { now: answers(now), before: answers(before) };
}

/** The summary's "Named in AI answers" box, which counts answers: held to the answers at the same two checks. */
export const fairNamedInAi = (body: Parts): FairAi => fairAi(body.summary?.namedInAi ?? null, checkAnswers(body));

/** The AI answers part's box and the summary's point, which count questions: held to the answers those were counted from. */
export const fairQuestions = (body: Parts): FairAi => fairAi(body.aiAnswers?.named ?? null, body.aiAnswers?.answers ?? checkAnswers(body));

/** Whether a leaderboard has places to give: at least two websites have its figure. */
export const hasPlaces = (figures: ReadonlyArray<number | null>): boolean => figures.filter((figure) => figure !== null).length > 1;
