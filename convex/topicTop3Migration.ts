import type { MutationCtx } from "./_generated/server";
import { topicKeywords } from "./topicReads";

/** Topics filled in one step: each reads all its keywords, up to a few thousand. */
const TOPICS_A_STEP = 5;

/**
 * Migration `2026-12-10-topic-top-3`: how many of each topic's keywords each website is in Google's top 3 for, filled on
 * the builds saved before it was counted, from the places already saved with each keyword. Nothing is bought or asked.
 */
export async function fillTopicTop3(ctx: MutationCtx, cursor: string | null, batchSize: number) {
  const page = await ctx.db.query("insightTopics").paginate({ cursor, numItems: Math.min(batchSize, TOPICS_A_STEP) });
  let updated = 0;
  for (const topic of page.page) {
    if (topic.sites.every((site) => site.top3 !== undefined)) continue;
    const places = (await topicKeywords(ctx, topic.buildId, topic.key)).flatMap((row) => row.places ?? []);
    // A topic whose places were never saved can't be counted, and is left as it was.
    if (places.length === 0 && topic.sites.some((site) => site.ranked > 0)) continue;
    await ctx.db.patch(topic._id, { sites: topic.sites.map((site, at) => ({ ...site, top3: places.filter((place) => place.site === at && place.position <= 3).length })) });
    updated += 1;
  }
  return { cursor: page.continueCursor, isDone: page.isDone, processed: page.page.length, updated };
}
