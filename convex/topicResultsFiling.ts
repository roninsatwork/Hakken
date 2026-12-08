import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import type { ActionCtx } from "./_generated/server";
import { parseSerpPage } from "./dataForSeoParsers";
import type { PullForParse } from "./seoCollectionParse";
import { normaliseKeyword } from "./seoJudgments";
import { serpSnapshotOf } from "./siteSerp";
import { getErrorMessage } from "./utils/lang";
import { DEFAULT_LOCATION_CODE } from "./utils/seoLocations";

/**
 * A topic keyword's top 20 for Insights (`topicResults.ts`), filed from the collection's results
 * (`seoCollectionParse.ts`): the page only. A website's place stays Visibility's, checked a hundred deep, as a page
 * twenty deep would call a website at 35 not found. A page that can't be read is recorded on its pull, as any other.
 */
export async function fileTopicPull(ctx: ActionCtx, pullId: Id<"seoDataPulls">, pull: PullForParse): Promise<null> {
  try {
    const sent = JSON.parse(pull.taskArgsJson ?? "{}") as Record<string, unknown>;
    const keyword = normaliseKeyword(typeof sent.keyword === "string" ? sent.keyword : "");
    if (!keyword) return null;
    await ctx.runMutation(internal.topicResults.fileTopicResults, {
      pullId,
      keyword,
      locationCode: typeof sent.location_code === "number" ? sent.location_code : DEFAULT_LOCATION_CODE,
      day: pull.runDay,
      serp: serpSnapshotOf(parseSerpPage(JSON.parse(pull.resultJson ?? "null"))),
    });
  } catch (error) {
    await ctx.runMutation(internal.seoCollectionParse.recordParseFailure, { pullId, error: getErrorMessage(error) });
  }
  return null;
}
