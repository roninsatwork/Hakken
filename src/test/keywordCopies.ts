import type { Id } from "@/convex/_generated/dataModel";
import type { MutationCtx } from "@/convex/_generated/server";
import { KEYWORD_COPY_FIELDS, keywordsCopyKey } from "@/convex/utils/keywordCopyLayout";

/** A keyword as a website's compact keyword copy holds it, with what a test does not care about filled in. */
export type CopiedKeyword = {
  keyword: string;
  /** Null for a search lost since: the copy keeps it with its page, marked LOST. */
  position: number | null;
  day: string;
  /** The page it ranks with; the home page when left out. */
  page?: string;
  volume?: number | null;
  intent?: string;
  difficulty?: number | null;
  traffic?: number | null;
};

/**
 * Write a website's keyword copy from a place, as its site rebuild would
 * (`siteKeywordCopy.ts`): for tests of what reads the copies — Content gap,
 * worked out from them when read (`siteContentGap.ts`) — without filing and
 * rebuilding each website first.
 */
export async function writeKeywordCopy(
  ctx: MutationCtx,
  websiteId: Id<"websites">,
  place: number,
  keywords: CopiedKeyword[],
  latestCheckDay: string | null = null,
): Promise<void> {
  const key = keywordsCopyKey(websiteId, place);
  const rows = keywords.map((entry, index) => [
    `k${index}`, entry.keyword, entry.position, entry.position === null ? "zz_none" : "p04_10", entry.page ?? "/", entry.volume ?? null, entry.intent ?? "BUYING", entry.position === null ? "LOST" : "SAME", 0, entry.day,
    null, null, entry.traffic ?? null, entry.difficulty ?? null,
  ]);
  await ctx.db.insert("siteListCopies", {
    kind: "keywords", key, buildId: "test", fields: [...KEYWORD_COPY_FIELDS], rows: rows.length, parts: 1, cut: null,
    meta: { latestCheckDay }, builtAt: Date.now(),
  });
  await ctx.db.insert("siteListCopyParts", { kind: "keywords", key, buildId: "test", part: 0, data: JSON.stringify(rows) });
}
