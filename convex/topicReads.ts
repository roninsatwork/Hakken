import type { Doc, Id } from "./_generated/dataModel";
import type { QueryCtx } from "./_generated/server";

/**
 * The long lists Insights' Topics read whole, each a part at a time along its index, so no list is cut short at a
 * row count nobody sees: a build's topics, a topic's keywords, a build's keywords and the newest site audit's pages.
 * Each part goes on from the last row's value in its index, which no two rows of the list share.
 */

type Reader = Pick<QueryCtx, "db">;

/** Rows read in one part. */
const ROWS_A_PART = 500;

/** Every row a read gives, a part at a time: `read` takes the last value read, null to start, and reads one part. */
async function inParts<Row>(read: (after: string | null) => Promise<Row[]>, valueOf: (row: Row) => string): Promise<Row[]> {
  const rows: Row[] = [];
  for (let after: string | null = null; ;) {
    const part = await read(after);
    rows.push(...part);
    if (part.length < ROWS_A_PART) return rows;
    after = valueOf(part[part.length - 1] as Row);
  }
}

/** Every topic of a build, in the order of their keys. */
export async function buildTopics(ctx: Reader, buildId: Id<"insightTopicBuilds">): Promise<Doc<"insightTopics">[]> {
  return await inParts(
    (after) => ctx.db.query("insightTopics").withIndex("by_build_key", (q) => (after === null ? q.eq("buildId", buildId) : q.eq("buildId", buildId).gt("key", after))).take(ROWS_A_PART),
    (row) => row.key,
  );
}

/** Every keyword of one topic in a build. */
export async function topicKeywords(ctx: Reader, buildId: Id<"insightTopicBuilds">, topicKey: string): Promise<Doc<"insightTopicKeywords">[]> {
  return await inParts(
    (after) => ctx.db.query("insightTopicKeywords").withIndex("by_build_topic", (q) => {
      const topic = q.eq("buildId", buildId).eq("topicKey", topicKey);
      return after === null ? topic : topic.gt("keyword", after);
    }).take(ROWS_A_PART),
    (row) => row.keyword,
  );
}

/** Every keyword of a build, placed, left out or still to place. */
export async function buildKeywords(ctx: Reader, buildId: Id<"insightTopicBuilds">): Promise<Doc<"insightTopicKeywords">[]> {
  return await inParts(
    (after) => ctx.db.query("insightTopicKeywords").withIndex("by_build_keyword", (q) => (after === null ? q.eq("buildId", buildId) : q.eq("buildId", buildId).gt("keyword", after))).take(ROWS_A_PART),
    (row) => row.keyword,
  );
}

/** Every page one site audit found. */
export async function auditPages(ctx: Reader, pullId: Id<"seoDataPulls">): Promise<Doc<"siteCrawlPages">[]> {
  return await inParts(
    (after) => ctx.db.query("siteCrawlPages").withIndex("by_pull_page", (q) => (after === null ? q.eq("pullId", pullId) : q.eq("pullId", pullId).gt("page", after))).take(ROWS_A_PART),
    (row) => row.page,
  );
}
