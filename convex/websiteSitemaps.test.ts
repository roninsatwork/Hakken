import { convexTest } from "convex-test";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { api, internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import schema from "./schema";

/**
 * Settings → a website → Sitemap (sitemap-and-freshness-plan-2026-12-18.md, steps 1 and 2): what the page shows, an
 * address checked on the website itself only, and the company saying it has none. Only DNS and the connection are faked.
 */
const { served, connected } = vi.hoisted(() => ({ served: { pages: {} as Record<string, { status?: number; body?: string }> }, connected: [] as string[] }));
vi.mock("./utils/safeWorkflowHttp", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./utils/safeWorkflowHttp")>();
  return {
    ...actual,
    assertWorkflowTargetResolvesPublicly: (url: string) => actual.assertWorkflowTargetResolvesPublicly(url, async () => [{ address: "104.21.1.1" }]),
    fetchPinnedAddress: async (url: string) => {
      connected.push(url);
      const page = served.pages[url];
      return new Response(page?.body ?? "", { status: page ? page.status ?? 200 : 404 });
    },
  };
});

const harness = () => convexTest(schema, import.meta.glob("./**/*.*s"));
type Harness = ReturnType<typeof harness>;
const urlset = (urls: string[]) => `<urlset>${urls.map((url) => `<url><loc>${url}</loc><lastmod>2026-11-01</lastmod></url>`).join("")}</urlset>`;

async function company(t: Harness, host = "conterra.example") {
  const { companyId, websiteId, siteId, rivalId, adminId, memberId } = await t.run(async (ctx) => {
    const now = Date.now();
    const companyId = await ctx.db.insert("companies", { name: host, createdAt: now });
    const websiteId = await ctx.db.insert("websites", { host, displayHost: host, firstSeenAt: now });
    const siteId = await ctx.db.insert("companyWebsites", { companyId, websiteId, relationship: "OWNED", locationCode: 2826, createdAt: now });
    const rivalSite = await ctx.db.insert("websites", { host: `rival.${host}`, displayHost: `rival.${host}`, firstSeenAt: now });
    const rivalId = await ctx.db.insert("companyWebsites", { companyId, websiteId: rivalSite, relationship: "TRACKED", againstWebsiteId: websiteId, createdAt: now });
    const person = async (role: "ADMIN" | "USER") => await ctx.db.insert("users", { email: `${role}@${host}`.toLowerCase(), name: role, role, companyId, createdAt: now } as never);
    return { companyId, websiteId, siteId, rivalId, adminId: await person("ADMIN"), memberId: await person("USER") };
  });
  return { companyId, websiteId, siteId, rivalId, admin: t.withIdentity({ subject: `${adminId}|session` }), member: t.withIdentity({ subject: `${memberId}|session` }) };
}

const none = async (t: Harness, websiteId: Id<"websites">) => await t.run(async (ctx) => {
  await ctx.db.insert("siteSitemaps", { websiteId, source: "NONE", files: [], pages: 0, cut: false, problem: "NONE_FOUND", day: "2026-12-18", readAt: 1 });
});

beforeEach(() => {
  served.pages = {};
  connected.length = 0;
});

describe("Settings' Sitemap page", () => {
  test("not looked for, not found, said to have none, then found at the address given, its pages dated", async () => {
    const t = harness();
    const { websiteId, siteId, admin, member } = await company(t);
    expect(await member.query(api.websiteSitemaps.mySitemap, { siteId })).toMatchObject({ state: "NOT_READ", pages: 0, collecting: false, reading: false });
    await none(t, websiteId);
    expect(await member.query(api.websiteSitemaps.mySitemap, { siteId })).toMatchObject({ state: "NOT_FOUND", address: null });

    await admin.mutation(api.websiteSitemaps.sayNoSitemap, { siteId });
    expect(await member.query(api.websiteSitemaps.mySitemap, { siteId })).toMatchObject({ state: "NONE" });

    // The next reading still looks, and finding none leaves what was said.
    await t.action(internal.sitemapRead.readWebsiteSitemap, { websiteId });
    expect(await member.query(api.websiteSitemaps.mySitemap, { siteId })).toMatchObject({ state: "NONE" });

    served.pages["https://conterra.example/pages.xml"] = { body: urlset(["https://conterra.example/", "https://conterra.example/about/"]) };
    expect(await admin.action(api.websiteSitemaps.checkMySitemap, { siteId, address: " conterra.example/pages.xml " })).toBe("FOUND");
    expect(await member.query(api.websiteSitemaps.mySitemap, { siteId })).toMatchObject({ reading: true });
    await t.action(internal.sitemapRead.readWebsiteSitemap, { websiteId, given: "https://conterra.example/pages.xml" });
    expect(await member.query(api.websiteSitemaps.mySitemap, { siteId })).toMatchObject({
      state: "FOUND", address: "https://conterra.example/pages.xml", pages: 2, reading: false,
      files: [{ name: "pages.xml", pages: 2, problem: null, cut: false }],
    });
    await expect(admin.mutation(api.websiteSitemaps.sayNoSitemap, { siteId })).rejects.toThrow();
    expect((await t.run(async (ctx) => await ctx.db.query("auditLogs").collect())).map((log) => log.actionType)).toEqual(["SITEMAP_NONE", "SITEMAP_ADDRESS_GIVEN"]);
  });

  test("an address on another website is refused without being opened; one with no sitemap, or that won't open, says so and changes nothing", async () => {
    const t = harness();
    const { websiteId, siteId, admin } = await company(t);
    await none(t, websiteId);
    for (const address of ["https://evil.test/sitemap.xml", "https://conterra.example.evil.test/s.xml", "javascript:alert(1)"]) {
      expect(await admin.action(api.websiteSitemaps.checkMySitemap, { siteId, address })).toBe("OTHER_WEBSITE");
    }
    expect(connected).toEqual([]);
    expect(await admin.action(api.websiteSitemaps.checkMySitemap, { siteId, address: "https://conterra.example/site-map" })).toBe("NOT_A_SITEMAP");
    served.pages["https://conterra.example/site-map"] = { body: "<html>Our pages</html>" };
    expect(await admin.action(api.websiteSitemaps.checkMySitemap, { siteId, address: "https://conterra.example/site-map" })).toBe("NOT_A_SITEMAP");
    served.pages["https://conterra.example/site-map"] = { status: 403, body: "Just a moment..." };
    expect(await admin.action(api.websiteSitemaps.checkMySitemap, { siteId, address: "https://conterra.example/site-map" })).toBe("NOT_OPENED");
    const held = await t.run(async (ctx) => await ctx.db.query("siteSitemaps").unique());
    expect(held?.given).toBeUndefined();
    expect(await t.run(async (ctx) => await ctx.db.system.query("_scheduled_functions").collect())).toEqual([]);
  });

  test("only the company's own websites, and only its admin changes one", async () => {
    const t = harness();
    const ours = await company(t);
    const theirs = await company(t, "other.example");
    await none(t, ours.websiteId);
    expect(await theirs.admin.query(api.websiteSitemaps.mySitemap, { siteId: ours.siteId })).toBeNull();
    expect(await ours.admin.query(api.websiteSitemaps.mySitemap, { siteId: ours.rivalId })).toBeNull();
    await expect(theirs.admin.action(api.websiteSitemaps.checkMySitemap, { siteId: ours.siteId, address: "https://conterra.example/s.xml" })).rejects.toThrow();
    await expect(ours.member.action(api.websiteSitemaps.checkMySitemap, { siteId: ours.siteId, address: "https://conterra.example/s.xml" })).rejects.toThrow();
    await expect(ours.member.mutation(api.websiteSitemaps.sayNoSitemap, { siteId: ours.siteId })).rejects.toThrow();
    expect(connected).toEqual([]);
  });
});
