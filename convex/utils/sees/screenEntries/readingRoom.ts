import type { SeesScreen } from "../screens";

/**
 * The Reading room's two pages with an eye (advice-in-ask-hakken-2026-12-12.md, question 5; Anthony, 12 December 2026: "News in
 * the eye"): a News story's own page and a Helpful content article's. "What it means for you" came off both, as it was written
 * once for every client. Now a press on the eye writes it for the company's own website, from the story's words and what the
 * business does, and keeps it for the next press (`seesAdvice.ts`, `readingMeanings`). The pages hand the eye the story as it
 * shows it: what it is, its title, where it's from and when, and a Google update's rollout. They hold no website's figures.
 */
export const READING_ROOM_SCREENS: Readonly<Record<string, Partial<SeesScreen> & { about: string }>> = {
  "readingRoom.story": {
    writer: "INSIGHTS_HEAD_OF_STRATEGY",
    about: "one News story in the Reading room: a Google update, a video, a post or an article about Google, SEO or AI search, and what it means for the company's own website",
    parts: [
      "the story: what it is, its title, where it's from and when it was published",
      "a Google update's rollout: the day it started, and the day it finished or may finish",
      "the story's summary, then a link to the original and a way to ask about it",
    ],
    never: [
      "money: what anything earned, costs or is worth. The story is about Google, not the business's sales",
      "a figure, a date or a fact the story doesn't give: say only what it says",
      "the website's own figures as the story's doing: nothing here shows them, so never say a story moved them",
    ],
  },
  "readingRoom.article": {
    writer: "INSIGHTS_HEAD_OF_STRATEGY",
    about: "one Helpful content article in the Reading room, written by another website about Google, SEO or AI search, and what it means for the company's own website",
    parts: [
      "the article: its title, its publication and the day it was added",
      "its short summary, who wrote it, when, its length and its topic",
      "the whole article as its author wrote it, then more articles on its topic",
    ],
    never: [
      "money: what anything earned, costs or is worth. The article is about Google, not the business's sales",
      "a figure, a date or a fact the article doesn't give: say only what it says",
      "the website's own figures as the article's doing: nothing here shows them, so never say an article moved them",
    ],
  },
};
