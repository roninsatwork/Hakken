import { isNumber, partWithFacts, rowsOf, type OwnFound, type Row } from "./shared";
import { vsBeside } from "./visibilityMarket";

/**
 * Visibility → Reviews → a review's own page (advice-in-ask-hakken-2026-12-12.md): its figures, as its boxes show them. The
 * review's stars beside your average, and the topic it praises against all your reviews on the profile. Figures from
 * `eyeData/visibilityReview.ts`, which hands no reviewer's name and no review's words, so no finding can name or quote one.
 * How long it has waited is handed as a figure, with nothing to set it beside: the writer reads it from there.
 */

/** A review of 3 stars or fewer: the one most worth answering well. */
const LOW_STARS = 3;
const SCORE_LOW = 1.6;
const SCORE_BELOW_AVERAGE = 1.3;
const SCORE_AT_AVERAGE = 1;
const SCORE_PRAISE = 1.2;

export function reviewFindings(data: Row): OwnFound[] {
  const found: OwnFound[] = [];
  const stars = isNumber(data.stars) ? data.stars : null;
  const average = isNumber(data.averageStars) ? data.averageStars : null;
  if (stars !== null && average !== null) {
    const score = stars <= LOW_STARS ? SCORE_LOW : stars < average ? SCORE_BELOW_AVERAGE : SCORE_AT_AVERAGE;
    found.push(vsBeside("stars", "This review", "rating", stars, average, "Your average", score));
  }
  // The topic the page's box shows: the one this review praises that most of your reviews praise.
  const whole = isNumber(data.reviewsOnProfile) ? data.reviewsOnProfile : 0;
  const top = rowsOf(data.praisedTopics).find((row) => typeof row.topic === "string" && isNumber(row.reviewsPraisingIt) && row.reviewsPraisingIt > 0);
  if (top && whole > 0) {
    found.push(partWithFacts("praise", `Praise for ${top.topic as string}`, "reviews", top.reviewsPraisingIt as number, whole, SCORE_PRAISE, { of: "the reviews on this profile" }));
  }
  return found;
}
