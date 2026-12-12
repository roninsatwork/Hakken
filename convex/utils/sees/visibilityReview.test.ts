import { describe, expect, test } from "vitest";
import en from "@/messages/en.json";
import { expectEyeHolds } from "@/src/test/eyeHolds";
import { readFixture } from "@/src/test/readFixture";
import { reviewEyeData, type ReviewRecordForEye } from "./eyeData/visibilityReview";
import { findingWords, type Finding } from "./findings";
import { pageDataFor } from "./pageData";
import { pageFindings } from "./pageFindings";

/**
 * A review's own page's eye (Visibility → Reviews → a review; advice-in-ask-hakken-2026-12-12.md). The page has no date
 * menu: it shows one review, so it's held to six reviews written by hand in the shape `siteReviews.reviewRecord` answers
 * (`reviewByHand.json`): waiting with words, a low one waiting, one replied to on a day, one with stars only replied to
 * roughly, one with stars only waiting, and a first review with no average yet. Each page's figures are built as the page
 * builds them (`reviewEyeData`), cut as the eye cuts them (`pageDataFor`), read by its rules (`own/visibilityReview.ts`),
 * and its eye is held to its promises (`expectEyeHolds`).
 */

type Name = "waitingWithWords" | "lowWaiting" | "repliedOnADay" | "starsOnlyRepliedRoughly" | "starsOnlyWaiting" | "firstReview";
type Review = ReviewRecordForEye & { review: NonNullable<ReviewRecordForEye["review"]> & { name: string | null }; office: { source: string } };
const { today, reviews }: { today: string; reviews: Record<Name, Review> } = readFixture("reviewByHand");
const SCREEN = "visibility.review";
const SOURCES = en.sites.reviews.sources as Record<string, string>;
const eyeOf = (name: Name) => reviewEyeData(reviews[name], today, SOURCES[reviews[name].office.source]);

function said(name: Name): { findings: Finding[]; words: string[] } {
  const data = eyeOf(name);
  expectEyeHolds(SCREEN, data);
  const findings = pageFindings(SCREEN, pageDataFor(data, SCREEN));
  const words = findings.map(findingWords);
  // Never the reviewer: not their name, not their words, in what the eye is handed or what it finds.
  const { name: reviewer, text } = reviews[name].review;
  const handed = JSON.stringify(data);
  for (const part of [reviewer, text?.trim()].filter((one): one is string => Boolean(one))) expect(handed).not.toContain(part);
  for (const line of words) {
    expect(line, line).not.toMatch(/£|\$|€|cost|worth|spend/i);
    expect(line, line).not.toMatch(/undefined|NaN|null/);
  }
  return { findings, words };
}

describe("a review's own page's eye finds what its boxes show, and never the reviewer", () => {
  test("every review builds, and its eye holds", () => {
    for (const name of Object.keys(reviews) as Name[]) said(name);
  });

  test("a five-star review still waiting: its stars beside your average, the topic it praises, and how long it has waited", () => {
    const { findings, words } = said("waitingWithWords");
    expect(words, words.join("\n")).toEqual([
      "Praise for team: 12 of the reviews on this profile, 80%.",
      "This review: star rating 5, against 4.9 for Your average.",
    ]);
    expect(findings[0].params).toMatchObject({ value: 12, outOf: 15, measure: "reviews" });
    // Waiting since 18 January 2024: handed as a figure for the writer, with nothing to set it beside.
    expect(eyeOf("waitingWithWords")).toMatchObject({ replied: false, daysWaiting: 1059, withWords: true, localGuide: true, reviewSite: "Google", business: "Ronins", town: "Guildford" });
    expect(eyeOf("waitingWithWords")?.praisedTopics).toEqual([{ topic: "team", reviewsPraisingIt: 12 }, { topic: "skills", reviewsPraisingIt: 9 }]);
  });

  test("a two-star complaint waiting: its stars below your average lead, and what it complains about is handed, not counted", () => {
    const { findings, words } = said("lowWaiting");
    expect(findings.map((one) => one.kind), words.join("\n")).toEqual(["rowBelow"]);
    expect(findings[0].params).toMatchObject({ name: "This review", value: 2, mean: 4.3, other: "Your average" });
    expect(eyeOf("lowWaiting")).toMatchObject({ daysWaiting: 21, praisedTopics: [], complainsAbout: ["delivery", "phone"] });
  });

  test("a review replied to: the day of the reply, where Google gives one, and no wait", () => {
    said("repliedOnADay");
    expect(eyeOf("repliedOnADay")).toMatchObject({ replied: true, repliedOn: "2026-10-03" });
    expect(eyeOf("repliedOnADay")).not.toHaveProperty("daysWaiting");
    const rough = eyeOf("starsOnlyRepliedRoughly");
    expect(rough).toMatchObject({ replied: true, withWords: false });
    expect(rough).not.toHaveProperty("repliedOn");
  });

  test("stars only, waiting: the stars beside your average, and no words to reply to", () => {
    const { words } = said("starsOnlyWaiting");
    expect(words).toEqual(["This review: star rating 5, against 4.3 for Your average."]);
    expect(eyeOf("starsOnlyWaiting")).toMatchObject({ withWords: false, daysWaiting: 7 });
  });

  test("a first review on another review site, with no average yet: the topic it praises only", () => {
    const { words } = said("firstReview");
    expect(words).toEqual(["Praise for service: 1 of the reviews on this profile, 100%."]);
    expect(eyeOf("firstReview")).toMatchObject({ reviewSite: "Trustpilot" });
    expect(eyeOf("firstReview")).not.toHaveProperty("town");
  });

  test("a review not found, or still loading, hands the eye nothing", () => {
    expect(reviewEyeData(undefined, today, "Google")).toBeUndefined();
    expect(reviewEyeData({ found: false, office: null, review: null, average: null, reviews: 0 }, today, "Google")).toBeUndefined();
  });
});
