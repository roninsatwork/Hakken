/**
 * What a review's own page hands its eye (Visibility → Reviews → a review; advice-in-ask-hakken-2026-12-12.md): the review's
 * stars beside the profile's average, whether it has a reply or how long it has waited for one, and the topics it praises
 * with how many of the profile's reviews praise each. Built here once, so the page and its test (`visibilityReview.test.ts`)
 * hand the rules (`own/visibilityReview.ts`) the same figures.
 *
 * Never the reviewer: their name and their words stay on the page and out of the eye's figures (the screen's `never`: "never
 * name or quote a reviewer"). A press on a review still waiting, with words, writes the reply from the saved review itself
 * (`seesAdvice.ts`, `reviewDueOf`), never from these figures.
 */

const DAY_MS = 86_400_000;

/** One review's page as the page reads it (`siteReviews.reviewRecord`). */
export type ReviewRecordForEye = {
  found: boolean;
  office: { name: string; town: string | null } | null;
  review: {
    day: string;
    stars: number;
    text: string | null;
    guide: boolean;
    replyDay: string | null;
    replyRough: boolean;
    topics: ReadonlyArray<{ topic: string; praise: boolean; praisedIn: number }>;
  } | null;
  average: number | null;
  reviews: number;
};

/** The days between two days, "2026-12-01" to "2026-12-12" is 11. */
export const daysBetween = (from: string, to: string) => Math.max(0, Math.round((Date.parse(to) - Date.parse(from)) / DAY_MS));

/**
 * A review's page as its eye reads it, or nothing while it loads or when it isn't found. `today` is the UK day the page
 * counts the wait to; `site` the review site in the page's words ("Google").
 */
export function reviewEyeData(record: ReviewRecordForEye | null | undefined, today: string, site: string) {
  if (!record?.found || !record.review || !record.office) return undefined;
  const { review, office } = record;
  const praised = review.topics.filter((topic) => topic.praise).sort((left, right) => right.praisedIn - left.praisedIn);
  const replied = review.replyDay !== null;
  return {
    business: office.name,
    ...(office.town ? { town: office.town } : {}),
    reviewSite: site,
    reviewedOn: review.day,
    stars: review.stars,
    ...(record.average !== null ? { averageStars: Math.round(record.average * 10) / 10 } : {}),
    reviewsOnProfile: record.reviews,
    replied,
    // The day of the reply where Google says it; a rough one ("a year ago") isn't a day.
    ...(replied && !review.replyRough ? { repliedOn: review.replyDay } : {}),
    ...(replied ? {} : { daysWaiting: daysBetween(review.day, today) }),
    withWords: Boolean(review.text?.trim()),
    localGuide: review.guide,
    praisedTopics: praised.map((topic) => ({ topic: topic.topic, reviewsPraisingIt: topic.praisedIn })),
    complainsAbout: review.topics.filter((topic) => !topic.praise).map((topic) => topic.topic),
  };
}
