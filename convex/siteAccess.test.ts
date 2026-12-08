import { convexTest } from "convex-test";
import { describe, expect, test } from "vitest";
import schema from "./schema";
import { myRivals } from "./siteAccess";
import { loadSite } from "./websiteSiteRows";

/**
 * A website's group, the rest of the websites on its screens: its own website and every website tracked against it
 * (Anthony, 7 December 2026: "what is the point of tracking a website if we don't track it", then "the cap is the
 * number of tracked websites"). The group was cut from the company's first 200 holds until then, so a company holding
 * more left the websites it added last off every screen.
 */
const harness = () => convexTest(schema, import.meta.glob("./**/*.*s"));

describe("a website's group", () => {
  test("holds every website tracked against it, however many the company holds", async () => {
    const t = harness();
    const hosts = await t.run(async (ctx) => {
      const companyId = await ctx.db.insert("companies", { name: "Acme", createdAt: 1 });
      const website = (host: string) => ctx.db.insert("websites", { host, displayHost: host, firstSeenAt: 1 });
      const ownSite = await website("acme.test");
      const own = await ctx.db.insert("companyWebsites", { companyId, websiteId: ownSite, relationship: "OWNED", locationCode: 2826, createdAt: 1 });
      // A second website of the company's, with 200 of its own tracked, all added before the first one's.
      const otherSite = await website("acme-shop.test");
      await ctx.db.insert("companyWebsites", { companyId, websiteId: otherSite, relationship: "OWNED", locationCode: 2826, createdAt: 1 });
      for (let at = 0; at < 200; at += 1) {
        await ctx.db.insert("companyWebsites", { companyId, websiteId: await website(`shop-rival${at}.test`), relationship: "TRACKED", againstWebsiteId: otherSite, locationCode: 2826, createdAt: 1 });
      }
      for (const host of ["kyan.com", "cow-shed.com", "tomandco.co.uk"]) {
        await ctx.db.insert("companyWebsites", { companyId, websiteId: await website(host), relationship: "TRACKED", againstWebsiteId: ownSite, locationCode: 2826, createdAt: 1 });
      }
      const site = (await loadSite(ctx, own))!;
      return (await myRivals(ctx, site)).map((entry) => entry.summary.host);
    });
    expect(hosts).toEqual(["cow-shed.com", "kyan.com", "tomandco.co.uk"]);
  });
});
