import type { SeesScreen } from "../screens";
import { CLARITY_NEVER } from "./never";

/** Microsoft Clarity's pages in the eye's screen list (`screens.ts`), by key. */
export const CLARITY_SCREENS: Readonly<Record<string, Partial<SeesScreen> & { about: string }>> = {
  // Microsoft Clarity: how people behave on the pages (a specialist of its own, 2026-10-31).
  // Its four chart pages, each with its own rules (own/clarity.ts; ask-hakken-every-chart-page-plan-2026-11-03.md,
  // section 8). Clarity measures behaviour only, and its section shows only its own figures (Anthony: source sections
  // show their own data only; joining sources is for Insights).
  "clarity.overview": {
    about: "Clarity's Overview: how far down people read the website's pages, and where the pages broke, against the dates before where Clarity holds them",
    parts: [
      "the three boxes, each with its days as a small line: visits, how far down people read and visits where the page broke, each against the dates before where Clarity holds them",
      "the busiest pages as shapes, each filled as far down as people read, with the whole website as a dashed line",
      "each Classification's pages: how far down people read them, against the dates before",
    ],
    never: CLARITY_NEVER,
  },
  "clarity.pages": {
    about: "Clarity's Pages: each page's visits and their move, how far down people read it, who left in seconds and where it broke",
    parts: [
      "the chart: how far down people read each page ticked in the table, day by day, up to five",
      "the table: every page with its visits and their move, how far down people read it, who left in seconds and visits where it broke, with a filter for Classification and for pages read less than a quarter of the way",
    ],
    never: CLARITY_NEVER,
  },
  "clarity.page": {
    about: "one page's own screen in Clarity: how far down people read it against the dates before and the whole website, who left in seconds and clicks that did nothing",
    parts: [
      "the four boxes: visits, how far down people read, left in seconds and clicks that did nothing, each against the dates before",
      "this page beside the whole website: how far down people read, left in seconds, clicks that did nothing and visits where it broke",
      "how far down people read the page day by day, beside the whole website",
    ],
    never: CLARITY_NEVER,
  },
  "clarity.errors": {
    about: "Clarity's Errors: the visits where a page broke or a click broke it, the days they happened and the pages that broke",
    parts: [
      "the four boxes: visits where the page broke, clicks that broke the page, pages that broke and days a page broke, each against the dates before where Clarity holds them",
      "the visits where a page broke, day by day, with the dates before under the line",
      "the pages that broke, each with its move, the browser and device it mostly broke on and a recording to watch",
    ],
    never: CLARITY_NEVER,
  },
  // Visibility: the pages the prefixes below don't already describe. The websites list and a draft carry no eye
  // (Anthony, 2026-11-03: "We dont need the eye on non website data related pages").,
};
