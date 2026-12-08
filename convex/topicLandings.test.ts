import { convexTest } from "convex-test";
import { describe, expect, test } from "vitest";
import { internal } from "./_generated/api";
import schema from "./schema";

/**
 * Where a ranking address lands, checked once a month for every tracked website's ranking pages (Anthony, 8 December
 * 2026: "fix everything", after pixelfield.co.uk's old city addresses counted as pages of their own though each sends
 * people on to its London page). The build's landing step asks only for the addresses nobody has checked this month,
 * and every figure then counts an address as where it lands.
 */

const harness = () => convexTest(schema, import.meta.glob("./**/*.*s"));

const LEEDS = "https://pixelfield.co.uk/web-design-leeds/";
const LONDON = "https://pixelfield.co.uk/web-design-london/";
const BLOG = "https://pixelfield.co.uk/blog/";
const READ_ONLY = "https://pixelfield.co.uk/read/";

async function readPage(t: ReturnType<typeof harness>, url: string, landedUrl: string, month: string) {
  await t.run(async (ctx) => {
    await ctx.db.insert("topicPageReads", {
      url, landedUrl, host: "pixelfield.co.uk", month, status: "READ", words: 100, headings: [], links: [], figures: 0, author: false,
      dates: [], updated: [], faq: false, text: "", readAt: Date.now(),
    });
  });
}

describe("where ranking addresses land (8 December 2026)", () => {
  test("only addresses nobody checked or read this month are checked", async () => {
    const t = harness();
    await t.mutation(internal.topicPages.saveLandingsInternal, { landings: [{ url: LEEDS, month: "2026-12", landedUrl: LONDON, code: 200 }] });
    await readPage(t, READ_ONLY, READ_ONLY, "2026-12");
    await readPage(t, BLOG, BLOG, "2026-11");
    const read = await t.query(internal.topicPages.unlandedInternal, { urls: [LEEDS, READ_ONLY, BLOG, LONDON], month: "2026-12" });
    expect(read).toEqual({ left: [BLOG, LONDON], checked: 4 });
  });

  test("an address is saved once a month, whoever checks it again", async () => {
    const t = harness();
    await t.mutation(internal.topicPages.saveLandingsInternal, { landings: [{ url: LEEDS, month: "2026-12", landedUrl: LONDON, code: 200 }] });
    await t.mutation(internal.topicPages.saveLandingsInternal, { landings: [{ url: LEEDS, month: "2026-12", problem: "TIMEOUT" }] });
    const rows = await t.run(async (ctx) => (await ctx.db.query("topicPageLandings").collect()).map((row) => row.landedUrl ?? row.problem));
    expect(rows).toEqual([LONDON]);
  });

  test("a checked address counts as where it lands, a read page too, and one that couldn't be checked as Google shows it", async () => {
    const t = harness();
    await t.mutation(internal.topicPages.saveLandingsInternal, {
      landings: [
        { url: LEEDS, month: "2026-12", landedUrl: LONDON, code: 200 },
        { url: LONDON, month: "2026-12", landedUrl: LONDON, code: 200 },
        { url: BLOG, month: "2026-12", problem: "TIMEOUT" },
      ],
    });
    await readPage(t, BLOG, "https://pixelfield.co.uk/news/", "2026-11");
    const landed = await t.query(internal.topicMap.landedAddressesInternal, { urls: [LEEDS, LONDON, BLOG, READ_ONLY], months: ["2026-12", "2026-11"] });
    expect(landed).toEqual({
      landed: [
        { url: LEEDS, landedUrl: LONDON },
        { url: BLOG, landedUrl: "https://pixelfield.co.uk/news/" },
      ],
      checked: 4,
    });
  });

  test("landings more than two months old are cleared", async () => {
    const t = harness();
    await t.mutation(internal.topicPages.saveLandingsInternal, {
      landings: [
        { url: LEEDS, month: "2026-09", landedUrl: LONDON, code: 200 },
        { url: LEEDS, month: "2026-10", landedUrl: LONDON, code: 200 },
        { url: LEEDS, month: "2026-12", landedUrl: LONDON, code: 200 },
      ],
    });
    await t.mutation(internal.topicPages.clearOldLandings, { month: "2026-12" });
    const months = await t.run(async (ctx) => (await ctx.db.query("topicPageLandings").collect()).map((row) => row.month));
    expect(months).toEqual(["2026-10", "2026-12"]);
  });
});
