import { v, type Infer } from "convex/values";

/**
 * Advice written by the eye when it's pressed, and never before (advice-in-ask-hakken-2026-12-12.md; Anthony, 12 December
 * 2026: "Just remove them from the all the pages and wire into the eye"). On a key topic or the whole website in Topics
 * Compared, the eye writes What to do: where you stand, then the steps. On a page to write in Topical Maps it writes what the
 * page needs, and on a page to improve what to change. On one of your reviews still waiting it writes the reply. On a News
 * story or a Helpful content article it writes what it means for the company's website. Each is saved where the page used to
 * read it, or beside the story for the website, so a second press, by anyone, is free while it's kept.
 */

export const adviceStepValidator = v.object({ title: v.string(), paragraphs: v.array(v.string()) });

export const seesAdviceValidator = v.union(
  v.object({ kind: v.literal("STEPS"), stand: v.array(v.string()), steps: v.array(adviceStepValidator) }),
  v.object({
    kind: v.literal("BRIEF"),
    status: v.union(v.literal("WRITE"), v.literal("IMPROVE")),
    /** The kind of page on the map: one that sells gets proof to add. */
    pageKind: v.string(),
    who: v.string(),
    headings: v.array(v.string()),
    questions: v.array(v.string()),
    words: v.array(v.string()),
    proof: v.array(v.string()),
    change: v.array(v.string()),
  }),
  /** A reply to one of your reviews still waiting, in your own voice, to copy and post on Google. */
  v.object({ kind: v.literal("REPLY"), text: v.string() }),
  /** What a News story or a Helpful content article means for the company's website: a few short paragraphs. */
  v.object({ kind: v.literal("MEANING"), paragraphs: v.array(v.string()) }),
);

export type SeesAdvice = Infer<typeof seesAdviceValidator>;

/**
 * What a press writes advice about: a key topic, the whole website, one page on a topical map, one of your reviews, or a
 * Reading room story (a News story or a Helpful content article).
 */
export type AdviceTarget =
  | { kind: "TOPIC"; groupKey: string }
  | { kind: "WEBSITE" }
  | { kind: "MAP_PAGE"; groupKey: string; pageKey: string }
  | { kind: "REVIEW"; review: string }
  | { kind: "STORY"; story: string }
  | { kind: "ARTICLE"; article: string };

const decoded = (part: string) => {
  try {
    return decodeURIComponent(part);
  } catch {
    return part;
  }
};

const TOPICS = /^\/app\/insights\/[^/?#]+\/topics\/?$/;
const TOPIC_GROUP = /^\/app\/insights\/[^/?#]+\/topics\/group\/([^/?#]+)\/?$/;
const MAP_PAGE = /^\/app\/insights\/[^/?#]+\/topical-maps\/topic\/([^/?#]+)\/page\/([^/?#]+)\/?$/;
const REVIEW = /^\/app\/sites\/[^/?#]+\/reviews\/review\/?$/;
/** A News story's page and a Helpful content article's, each named by its record in the path. */
const STORY = /^\/app\/news\/([^/?#]+)\/?$/;
const ARTICLE = /^\/app\/helpful-content\/([^/?#]+)\/?$/;

/** The advice a press on this screen writes, from its address, or null where the eye gives its usual answer. */
export function adviceTargetOf(screen: string, path: string): AdviceTarget | null {
  const clean = path.split(/[?#]/)[0] ?? "";
  if (screen === "insights.topics" && TOPICS.test(clean)) return { kind: "WEBSITE" };
  const group = TOPIC_GROUP.exec(clean);
  if (screen === "insights.topicGroup" && group?.[1]) return { kind: "TOPIC", groupKey: decoded(group[1]) };
  const page = MAP_PAGE.exec(clean);
  if (screen === "insights.mapPage" && page?.[1] && page[2]) return { kind: "MAP_PAGE", groupKey: decoded(page[1]), pageKey: decoded(page[2]) };
  if (screen === "visibility.review" && REVIEW.test(clean)) {
    const review = new URLSearchParams(path.split("?")[1]?.split("#")[0] ?? "").get("review");
    if (review) return { kind: "REVIEW", review };
  }
  const story = STORY.exec(clean);
  if (screen === "readingRoom.story" && story?.[1]) return { kind: "STORY", story: decoded(story[1]) };
  const article = ARTICLE.exec(clean);
  if (screen === "readingRoom.article" && article?.[1]) return { kind: "ARTICLE", article: decoded(article[1]) };
  return null;
}

/**
 * The record a page's own address names, for the screens whose record is in the path rather than the query: a key topic in
 * Topics Compared, a key topic or one of its pages in Topical Maps, and a story or an article in the Reading room. Without
 * it every key topic's eye shared one saved answer, so a press on Branding showed what was written for AI.
 */
export function pathRecord(path: string): string {
  const clean = path.split(/[?#]/)[0] ?? "";
  const group = /\/insights\/[^/]+\/topics\/group\/([^/]+)/.exec(clean);
  if (group?.[1]) return `group=${group[1]}`;
  const map = /\/insights\/[^/]+\/topical-maps\/topic\/([^/]+)(?:\/page\/([^/]+))?/.exec(clean);
  if (map?.[1]) return map[2] ? `map=${map[1]}/${map[2]}` : `map=${map[1]}`;
  const story = STORY.exec(clean);
  if (story?.[1]) return `story=${story[1]}`;
  const article = ARTICLE.exec(clean);
  if (article?.[1]) return `article=${article[1]}`;
  return "";
}
