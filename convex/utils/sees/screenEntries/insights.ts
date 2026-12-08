import type { SeesScreen } from "../screens";

/**
 * Insights' pages in the eye's screen list (`screens.ts`): the SEO Report (insights-seo-report-plan-2026-12-07.md, phase
 * 9). Its writer is the Insights: SEO Report Agent, handed the report as it was saved, so the eye speaks of the month the
 * report covers and never of figures written since. The Reports list shows no one website's figures and has no eye.
 */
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
};
