import { convexTest } from "convex-test";
import { describe, expect, test } from "vitest";

import type { Id } from "./_generated/dataModel";
import { contentGapOf } from "./siteContentGap";
import { MOST_SEARCHED_FIRST, partsEach } from "./siteListCopies";
import { searchesWithin } from "./sitePageChecks";
import schema from "./schema";
import { metered } from "@/src/test/readMeter";
import { encodeCopyRows } from "./utils/copyColumns";
import { KEYWORD_COPY_FIELDS, keywordsCopyKey } from "./utils/keywordCopyLayout";

/**
 * Tracked websites keep as many keywords as the website they're compared with, up to 10,000 each (10 December 2026), where
 * they kept 1,000. A page that compares them all still fits in one read: Convex allows 16 MiB, 4,096 lookups and 32,000 records.
 */

const UK = 2826;
const MIB = 1024 * 1024;
/** A copy's part as live ones are cut: 700,000 bytes of rows is about 4,700 keywords. */
const ROWS_A_PART = 4_700;

/** A website's 10,000 keywords, the most searched first, its names as long as More Handles' are. */
const listOf = (site: string) => Array.from({ length: 10_000 }, (_, at) => [
  `k97${site}${String(at).padStart(27, "0")}`.slice(0, 32), `antique brass door handle ${site} ${at}`, 1 + (at % 90), "p11_20", `/door-furniture/handles/range-${at % 400}.html`,
  20_000 - at, "BUYING", "SAME", 0, "2026-11-15", "easy", 0.42, 3.1, 12,
]);

async function seed(tracked: number) {
  const t = convexTest(schema, import.meta.glob("./**/*.*s"));
  const ids = await t.run(async (ctx) => {
    const out: Id<"websites">[] = [];
    for (let at = 0; at <= tracked; at += 1) {
      const websiteId = await ctx.db.insert("websites", { host: `site-${at}.co.uk`, displayHost: `site-${at}.co.uk`, firstSeenAt: 1 });
      const rows = listOf(`s${at}`);
      const parts = Array.from({ length: Math.ceil(rows.length / ROWS_A_PART) }, (_, part) => rows.slice(part * ROWS_A_PART, (part + 1) * ROWS_A_PART));
      const key = keywordsCopyKey(websiteId, UK);
      await ctx.db.insert("siteListCopies", {
        kind: "keywords", key, buildId: "b", fields: [...KEYWORD_COPY_FIELDS], rows: rows.length, parts: parts.length, cut: null, builtAt: 1,
        meta: { rankingDay: "2026-11-15", latestCheckDay: "2026-11-15", previousCheckDay: null, order: MOST_SEARCHED_FIRST },
      });
      for (const [part, held] of parts.entries()) await ctx.db.insert("siteListCopyParts", { kind: "keywords", key, buildId: "b", part, data: encodeCopyRows(held, KEYWORD_COPY_FIELDS.length) });
      out.push(websiteId);
    }
    return out;
  });
  return { t, own: ids[0] as Id<"websites">, rivals: ids.slice(1) };
}

describe("pages comparing every tracked website, each with 10,000 keywords", () => {
  test("Content gap against 25 of them stays inside one read, and keeps each one's most searched", async () => {
    const { t, own, rivals } = await seed(25);
    const read = await t.run(async (ctx) => {
      const meter = metered(ctx.db);
      const gap = await contentGapOf({ db: meter.db }, { websiteId: own, place: UK }, rivals);
      return { bytes: meter.bytes(), rows: gap?.rows.length, top: gap?.rows.slice(0, 25).map((row) => row.volume) };
    });
    expect(read.bytes).toBeLessThan(15.5 * MIB);
    expect(read.rows).toBe(50_000);
    expect(new Set(read.top)).toEqual(new Set([20_000]));
  });

  test("with as many as Korda tracks, each list has two parts of the read, and past 22 one at most", () => {
    expect(partsEach(11)).toBe(2);
    expect(partsEach(22)).toBe(1);
    expect(partsEach(40)).toBe(0);
    expect(partsEach(0)).toBeGreaterThan(0);
  });

  test("a page's checks look up the same searches for every website, as many as fit", () => {
    const searches = Array.from({ length: 500 }, (_, at) => `search ${at}`);
    const every = Array.from({ length: 11 }, () => new Set(searches));
    // Three months of checks: 12 websites at 316 searches is 3,792 lookups.
    expect(searchesWithin(searches, every, 3)).toBe(316);
    // A year is 12 records a search.
    expect(searchesWithin(searches, every, 13)).toBe(179);
    expect(searchesWithin(searches, [], 13)).toBe(500);
    // Only a website that has the search is looked up for it.
    expect(searchesWithin(searches, [new Set(searches.slice(0, 10))], 13)).toBe(500);
  });
});
