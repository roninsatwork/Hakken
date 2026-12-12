import type { TopicFit } from "./topicFit";
import type { OwnForTopic } from "./topicOwnPages";

/**
 * A group of topics as its What to do reads it, such as Web design (Anthony, 9 December 2026: the groups are the main topics, and
 * "only create what to do for the main topics pages"). `stepTopics` (`topicSteps.ts`) picks the topics it may be written for.
 *
 * Free of Convex functions, so the run and the tests share one copy.
 */

/** A topic of the group as the build saved it: your website's figures first in `sites`, then each tracked website's. */
export type GroupTopic = {
  key: string;
  name: string;
  keywords: number;
  searches: number;
  /** Keywords a tracked website ranks for and your website doesn't, and the searches a month on them. */
  missing: number;
  missed: number;
  /** Whether the business sells it: absent where nothing was asked. */
  fit?: TopicFit;
  /** The most searched keywords a tracked website ranks for and your website doesn't. */
  missedSearches?: string[];
  /** The pages of your website nearest it, whether or not they rank, and how many products are it (`topicOwnPages.ts`). */
  own?: OwnForTopic;
  sites: { host: string; ranked: number; top3: number; page: string | null }[];
};

export type GroupFacts = { host: string; group: string; tracked: string[]; topics: GroupTopic[] };
