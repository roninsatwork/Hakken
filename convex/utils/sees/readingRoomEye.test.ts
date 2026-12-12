import { describe, expect, test } from "vitest";
import { expectEyeHolds } from "@/src/test/eyeHolds";
import { readFixture } from "@/src/test/readFixture";
import { adviceTargetOf, pathRecord } from "./advice";
import { articleEyeData, storyEyeData, type ArticleForEye, type StoryForEye } from "./eyeData/readingRoom";
import { checkMeaning, MEANING_MOST_PARAGRAPHS, meaningPrompt, meaningWrittenFor, rolloutWords, type MeaningStory } from "./meaning";
import { pageDataFor } from "./pageData";
import { pageFindings } from "./pageFindings";
import { seesScreenFor } from "./screens";

/**
 * The Reading room's two pages with an eye (advice-in-ask-hakken-2026-12-12.md, question 5; Anthony, 12 December 2026: "News in
 * the eye"): a News story's own page and a Helpful content article's. Neither has a date menu or a website's figures, so they're
 * held to stories written by hand in the shape their pages read them (`readingRoomStories.json`): a Google update rolling out,
 * one finished, one only announced, a video, and two articles. Each page's data is built as the page builds it, cut as the eye
 * cuts it, then read by its rules, which find nothing: the eye on these pages writes what the story means for the website
 * when it's pressed, never a finding. Its eye is held to its promises all the same (`expectEyeHolds`).
 */

type Stories = { stories: Record<string, StoryForEye & { summary: string }>; articles: Record<string, ArticleForEye & { summary: string }> };
const { stories, articles }: Stories = readFixture("readingRoomStories");
const STORY = "readingRoom.story";
const ARTICLE = "readingRoom.article";

describe("the eye on a Reading room story's page and an article's", () => {
  test.each(Object.keys(stories))("a story (%s): its page hands the eye the story as shown, and code finds nothing to say", (name) => {
    const data = storyEyeData(stories[name]);
    expectEyeHolds(STORY, data);
    const handed = pageDataFor(data, STORY) as { story: Record<string, unknown> };
    expect(handed.story).toMatchObject({ name: stories[name].title, from: stories[name].sourceName });
    // Never its words: a press reads the story itself on the server.
    expect(JSON.stringify(handed)).not.toContain(stories[name].summary);
    expect(pageFindings(STORY, handed)).toEqual([]);
  });

  test("a Google update hands its rollout: rolling out, finished or only announced", () => {
    expect(storyEyeData(stories.rollingOut).story).toMatchObject({ rollout: { started: "2026-12-10", mayTakeDays: 14 } });
    expect(storyEyeData(stories.finished).story).toMatchObject({ rollout: { started: "2026-11-10", finished: "2026-11-27" } });
    expect(storyEyeData(stories.announced).story).toEqual(expect.objectContaining({ rollout: { announced: true, comingIn: "2027-01" } }));
    expect(storyEyeData(stories.video).story).not.toHaveProperty("rollout");
  });

  test.each(Object.keys(articles))("an article (%s): its page hands the eye the article as shown, and code finds nothing to say", (name) => {
    const data = articleEyeData(articles[name]);
    expectEyeHolds(ARTICLE, data);
    const handed = pageDataFor(data, ARTICLE) as { article: Record<string, unknown> };
    expect(handed.article).toMatchObject({ name: articles[name].title, publication: articles[name].publication });
    expect(JSON.stringify(handed)).not.toContain(articles[name].summary);
    expect(pageFindings(ARTICLE, handed)).toEqual([]);
  });

  test("both pages are the Reading room's, on no feature switch, and each story keeps an answer of its own", () => {
    expect(seesScreenFor(STORY)).toMatchObject({ section: "readingRoom", writer: "INSIGHTS_HEAD_OF_STRATEGY", writes: true });
    expect(seesScreenFor(ARTICLE)).toMatchObject({ section: "readingRoom", writes: true });
    expect(adviceTargetOf(STORY, "/app/news/item_rolling")).toEqual({ kind: "STORY", story: "item_rolling" });
    expect(adviceTargetOf(ARTICLE, "/app/helpful-content/helpful_1")).toEqual({ kind: "ARTICLE", article: "helpful_1" });
    // Only on its own screen: the News list's address writes nothing.
    expect(adviceTargetOf(STORY, "/app/news")).toBeNull();
    expect(adviceTargetOf(STORY, "/app/helpful-content/helpful_1")).toBeNull();
    expect(pathRecord("/app/news/item_rolling")).toBe("story=item_rolling");
    expect(pathRecord("/app/helpful-content/helpful_1?topic=x")).toBe("article=helpful_1");
  });
});

describe("what the writer is told, and the checks on what it writes", () => {
  const story: MeaningStory = { kind: "a Google update", title: "December 2026 spam update", from: "Google", published: "2026-12-10", summary: "Google is rolling out a spam update.", background: "", rollout: rolloutWords({ startedOn: "2026-12-10", expectedDays: 14 }) };

  test("the story, the website and what the business does, with the background only where there is one", () => {
    const asked = JSON.parse(meaningPrompt(story, { host: "ours.example", sector: "Shopify agency", description: null }));
    expect(asked).toEqual({ website: "ours.example", business: "Shopify agency", story: expect.objectContaining({ what: "a Google update", rollout: "It started on 2026-12-10 and is still rolling out. Google said it may take up to 14 days." }) });
    expect(asked.story).not.toHaveProperty("background");
    expect(rolloutWords({ startedOn: "2026-12-12", comingIn: "" })).toBe("Announced. It hasn't started yet.");
  });

  test("plain short paragraphs pass; a dash, the software's name, a long one or a fourth are sent back", () => {
    expect(checkMeaning({ paragraphs: ["Google is checking for spam. Your pages are your own work, so you can leave them."] })).toEqual({ paragraphs: ["Google is checking for spam. Your pages are your own work, so you can leave them."], kept: ["Google is checking for spam. Your pages are your own work, so you can leave them."], faults: [] });
    const checked = checkMeaning({ paragraphs: ["Google is checking for spam — so watch your pages.", "Hakken will keep watch on it for you.", "x".repeat(500), "One.", "Two."] });
    expect(checked.paragraphs).toHaveLength(MEANING_MOST_PARAGRAPHS);
    expect(checked.kept).toEqual([]);
    expect(checked.faults.join("\n")).toMatch(/at most 3[\s\S]*em dashes[\s\S]*names the software[\s\S]*too long/);
    expect(checkMeaning("not json").faults).toEqual(["The answer had no paragraphs."]);
  });

  test("a meaning is written again once the story's words change", () => {
    expect(meaningWrittenFor(story)).toBe(meaningWrittenFor({ ...story }));
    expect(meaningWrittenFor({ ...story, rollout: rolloutWords({ startedOn: "2026-12-10", finishedOn: "2026-12-20" }) })).not.toBe(meaningWrittenFor(story));
  });
});
