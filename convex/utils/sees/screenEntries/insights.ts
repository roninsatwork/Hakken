import type { SeesScreen } from "../screens";

/**
 * Insights' pages in the eye's screen list (`screens.ts`): the SEO Report (insights-seo-report-plan-2026-12-07.md, phase
 * 9). Its writer is the Insights: SEO Report Agent, handed the report as it was saved, so the eye speaks of the month the
 * report covers and never of figures written since. The Reports list shows no one website's figures: its eye is chat only.
 *
 * Topical Authority's four pages (8 December 2026) are written by the Insights: Topical Authority specialist, from the
 * month's topic map: Google's rankings for every keyword in each topic, for the website and every website it tracks.
 */
const TOPICS_NEVER = [
  "money: what a topic or a keyword is worth",
  "visits, clicks or conversions: the map measures where Google ranks the website, not who came",
  "a figure the page doesn't show, or a topic that isn't on it",
  "writing the page for them: the eye says what's missing and where, and the client writes it",
] as const;
export const INSIGHTS_SCREENS: Readonly<Record<string, Partial<SeesScreen> & { about: string }>> = {
  "insights.seoReport": {
    writer: "INSIGHTS_SEO_REPORT",
    about: "a website's monthly SEO Report: its last 30 days set against the 30 before, from every section's saved figures, written once a month and kept as written",
    parts: [
      "the executive summary and its four boxes: Organic Search visits, conversions, clicks in Google and how often AI answers named the website",
      "Google's core updates in the report's dates, and how much Google's results moved each day",
      "the leaderboards: the website against every website it tracks on domain rank, Google traffic, keywords in the top 3 and AI Overview mentions",
      "Performance: Google Analytics' and Search Console's figures day by day over 90 days, against the 90 before",
      "pages up and down in Google clicks, keywords won and lost, and quick wins 4th to 15th in Google",
      "leads by channel, AI answers by assistant, site health and the pages Google hasn't indexed",
      "the tracked pages' clicks, and how far down people read the busiest pages in Microsoft Clarity",
    ],
    never: [
      "money: what anything was worth or earned",
      "a figure from after the report's dates: the report is kept as it was written",
      "a source the website hasn't connected: its part says so, and there's nothing to say about it",
      "advertising spend, CRM or won deals: the report measures only what the sources measure",
    ],
  },
  "insights.topics": {
    writer: "INSIGHTS_TOPICAL_AUTHORITY",
    source: "market",
    about: "a website's topic map: every topic its keywords fall into, and how much of each it ranks for against every website it tracks",
    parts: [
      "the four boxes: topics, topics it ranks in, topics it covers best and pages that rank",
      "the map: each topic group and how much of it the website covers against the best tracked website",
      "the topics it misses: the searches a month it has no page ranking for",
    ],
    never: TOPICS_NEVER,
  },
  "insights.everyTopic": {
    writer: "INSIGHTS_TOPICAL_AUTHORITY",
    source: "market",
    about: "every topic on a website's topic map in one list, with its share of each topic's keywords and the website that leads it",
    parts: ["the list of topics: its share of each one's keywords, the leader's share and the searches it misses"],
    never: TOPICS_NEVER,
  },
  "insights.topicGroup": {
    writer: "INSIGHTS_TOPICAL_AUTHORITY",
    source: "market",
    about: "one group of topics on a website's topic map: each topic in it, its share of the keywords and who leads",
    parts: ["the group's topics: its share of each one's keywords, the leader's share and the searches it misses"],
    never: TOPICS_NEVER,
  },
  "insights.topic": {
    writer: "INSIGHTS_TOPICAL_AUTHORITY",
    source: "market",
    about: "one topic: where the website stands on it, the keywords in it the website ranks for, how many are on Google's page one, and its score on each part of covering a topic against the best tracked website",
    parts: [
      "where the website stands: the keywords it ranks for, those on page one and those it misses",
      "the parts of covering a topic: coverage, page one, depth, proof, links in, up to date and AI Overviews",
      "the tracked websites on the same topic",
      "What to do, the topic's own advice written once a month: the eye's steps send the reader to it or to the topic's pages",
    ],
    never: [
      ...TOPICS_NEVER,
      "advice of its own: the What to do box on the page holds the topic's advice, so each step sends the reader to it or to one of the topic's pages",
    ],
  },
};
