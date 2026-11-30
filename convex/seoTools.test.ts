import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { useMiddayUtc } from "@/src/test/realTime";

import { internal } from "./_generated/api";
import schema from "./schema";
import { setPoint } from "./positionHistory";
import { findSeoOperation, seoSiteOperationParams } from "./dataForSeoRegistry";
import type { Id } from "./_generated/dataModel";

// Works out "today" itself, beside code that does the same: kept at midday UTC
// so a run crossing midnight cannot give the two different days.
beforeEach(() => useMiddayUtc());
afterEach(() => vi.useRealTimers());

/**
 * The wall between one customer and another.
 *
 * A website record is shared: one host is stored once and used by everyone
 * tracking it, which means the record implicitly knows that a company and its
 * rival both watch the same site. Tenancy lives only on the join rows, and
 * nothing may start from a website and walk outward to its watchers. These
 * tests are that rule, stated as failures.
 *
 * The refusals matter as much as the permissions. A host this company does not
 * hold must be refused in exactly the words a host that does not exist is
 * refused in, or the difference between the two becomes a way of asking which
 * hosts the platform knows about.
 */

const harness = () => convexTest(schema, import.meta.glob("./**/*.*s"));
type Harness = ReturnType<typeof harness>;

async function seedCompany(t: Harness, name: string) {
  return await t.run(async (ctx) => await ctx.db.insert("companies", { name, createdAt: Date.now() }));
}

async function seedWebsite(t: Harness, host: string) {
  return await t.run(async (ctx) =>
    await ctx.db.insert("websites", { host, displayHost: host, firstSeenAt: Date.now() }));
}

async function hold(t: Harness, companyId: Id<"companies">, websiteId: Id<"websites">) {
  return await t.run(async (ctx) =>
    await ctx.db.insert("companyWebsites", { companyId, websiteId, createdAt: Date.now() }));
}

describe("reading a website's numbers", () => {
  test("a company reads a host it holds", async () => {
    const t = harness();
    const company = await seedCompany(t, "Ronins Agency");
    const website = await seedWebsite(t, "ourshop.com");
    await hold(t, company, website);

    const result = await t.query(internal.seoTools.readSeoMetrics, {
      companyId: company,
      host: "https://www.ourshop.com/uk",
    });

    // The URL is normalised to the host key on the way in, so the same site
    // written three ways is the same record.
    expect(result.host).toBe("ourshop.com");
  });

  test("a site it tracks counts as held", async () => {
    const t = harness();
    const company = await seedCompany(t, "Ronins Agency");
    const own = await seedWebsite(t, "ourshop.com");
    const rival = await seedWebsite(t, "rival.com");
    await hold(t, company, own);
    await t.run(async (ctx) =>
      await ctx.db.insert("companyWebsites", {
        companyId: company,
        websiteId: rival,
        relationship: "TRACKED",
        againstWebsiteId: own,
        createdAt: Date.now(),
      }));

    const result = await t.query(internal.seoTools.readSeoMetrics, {
      companyId: company,
      host: "rival.com",
    });

    expect(result.host).toBe("rival.com");
  });

  test("a host another company holds is refused", async () => {
    const t = harness();
    const ronins = await seedCompany(t, "Ronins Agency");
    const acme = await seedCompany(t, "Acme Ltd");
    const website = await seedWebsite(t, "secret.com");
    await hold(t, acme, website);

    // The record exists and has data on it. Existing is not entitlement.
    await expect(t.query(internal.seoTools.readSeoMetrics, {
      companyId: ronins,
      host: "secret.com",
    })).rejects.toThrow(/does not hold/);
  });

  test("an unheld host and an unknown host are refused identically", async () => {
    const t = harness();
    const ronins = await seedCompany(t, "Ronins Agency");
    const acme = await seedCompany(t, "Acme Ltd");
    await hold(t, acme, await seedWebsite(t, "held-by-acme.com"));

    const unheld = await t.query(internal.seoTools.readSeoMetrics, {
      companyId: ronins,
      host: "held-by-acme.com",
    }).catch((error: Error) => error.message);
    const unknown = await t.query(internal.seoTools.readSeoMetrics, {
      companyId: ronins,
      host: "never-seen.com",
    }).catch((error: Error) => error.message);

    // Compared with each host's own name taken out, because the refusal names
    // the host the caller asked about and the caller already knows that. What
    // must not differ is everything else: a distinguishable answer would turn
    // this tool into a way of asking which hosts the platform knows about, and
    // so which hosts somebody else is watching.
    expect(String(unheld).replace("held-by-acme.com", "HOST"))
      .toBe(String(unknown).replace("never-seen.com", "HOST"));
  });

  test("returns numbers, and no text from the open web", async () => {
    const t = harness();
    const company = await seedCompany(t, "Ronins Agency");
    const website = await seedWebsite(t, "ourshop.com");
    await hold(t, company, website);

    await t.run(async (ctx) => {
      await setPoint(ctx, {
        websiteId: website, keyword: "emergency plumber leeds", locationCode: 2826, day: new Date().toISOString().slice(0, 10),
      }, { position: 3, url: "https://ourshop.com/leeds", kind: "LIST" });
    });

    const result = await t.query(internal.seoTools.readSeoMetrics, {
      companyId: company,
      host: "ourshop.com",
    });

    expect(result.keywords[0]).toMatchObject({ keyword: "emergency plumber leeds", position: 3 });
    // The keyword is ours — we asked about it. A result title is not, and
    // there is no field here for one to arrive in.
    expect(Object.keys(result.keywords[0]).sort())
      .toEqual(["day", "keyword", "position", "searchVolume"]);
  });
});

describe("asking for one website now", () => {
  test("a host the company does not hold is refused before anything is queued", async () => {
    const t = harness();
    const ronins = await seedCompany(t, "Ronins Agency");
    const acme = await seedCompany(t, "Acme Ltd");
    await hold(t, acme, await seedWebsite(t, "secret.com"));

    await expect(t.mutation(internal.seoTools.requestSeoPull, {
      companyId: ronins,
      host: "secret.com",
      operationId: "backlinks_summary",
    })).rejects.toThrow(/does not hold/);

    expect(await t.run(async (ctx) => await ctx.db.query("seoDataPulls").collect())).toHaveLength(0);
  });

  test("asking twice in a day buys it once", async () => {
    const t = harness();
    const company = await seedCompany(t, "Ronins Agency");
    await hold(t, company, await seedWebsite(t, "ourshop.com"));

    const first = await t.mutation(internal.seoTools.requestSeoPull, {
      companyId: company,
      host: "ourshop.com",
      operationId: "backlinks_summary",
    });
    const second = await t.mutation(internal.seoTools.requestSeoPull, {
      companyId: company,
      host: "ourshop.com",
      operationId: "backlinks_summary",
    });

    // The ad hoc door goes through the same duplicate check as a scheduled
    // cycle, so an impatient agent cannot spend its way round the schedule.
    expect(first.reused).toBe(false);
    expect(second.reused).toBe(true);
    expect(await t.run(async (ctx) => await ctx.db.query("seoDataPulls").collect())).toHaveLength(1);
  });

  test("a call with its own cadence is not bought again inside it, however the agent asks", async () => {
    const t = harness();
    const company = await seedCompany(t, "Ronins Agency");
    const website = await seedWebsite(t, "ourshop.com");
    await hold(t, company, website);
    // A weekly list bought three days ago.
    const threeDaysAgo = Date.now() - 3 * 24 * 60 * 60 * 1000;
    await t.run(async (ctx) => {
      await ctx.db.insert("seoDataPulls", {
        operationId: "backlinks_list", family: "Backlinks", mode: "LIVE", target: "ourshop.com", websiteId: website,
        taskArgsJson: JSON.stringify(seoSiteOperationParams(findSeoOperation("backlinks_list")!, "ourshop.com")),
        status: "READY", tag: "bought", costUsd: 0.043, sandbox: false,
        submittedAt: threeDaysAgo, completedAt: threeDaysAgo,
      });
    });

    const asked = await t.mutation(internal.seoTools.requestSeoPull, {
      companyId: company,
      host: "ourshop.com",
      operationId: "backlinks_list",
    });
    expect(asked).toMatchObject({ ok: true, reused: true });
    expect(asked.message).toMatch(/at most that often/);
    expect(await t.run(async (ctx) => await ctx.db.query("seoDataPulls").collect())).toHaveLength(1);
  });

  test("what a collection never buys for a competitor is not bought for one by hand either", async () => {
    // Competitors are not crawled (finish-off plan, item 6): the crawl feeds
    // only a company's own websites' Site audit, page list and AI checks.
    const t = harness();
    const company = await seedCompany(t, "Ronins Agency");
    const rival = await seedWebsite(t, "rival.com");
    await t.run(async (ctx) => await ctx.db.insert("companyWebsites", { companyId: company, websiteId: rival, relationship: "TRACKED", createdAt: Date.now() }));

    const asked = await t.mutation(internal.seoTools.requestSeoPull, { companyId: company, host: "rival.com", operationId: "site_crawl" });
    expect(asked).toMatchObject({ ok: false, reused: false });
    expect(asked.message).toMatch(/own websites only/);
    expect(await t.run(async (ctx) => await ctx.db.query("seoDataPulls").collect())).toHaveLength(0);
  });

  test("a competitor's two-year history is bought by hand, and only once a day", async () => {
    const t = harness();
    const company = await seedCompany(t, "Ronins Agency");
    const rival = await seedWebsite(t, "rival.com");
    await t.run(async (ctx) => await ctx.db.insert("companyWebsites", { companyId: company, websiteId: rival, relationship: "TRACKED", createdAt: Date.now() }));

    for (const operationId of ["ranking_history", "backlinks_history"]) {
      expect(await t.mutation(internal.seoTools.requestSeoPull, { companyId: company, host: "rival.com", operationId }))
        .toMatchObject({ ok: true, reused: false });
    }
    expect(await t.mutation(internal.seoTools.requestSeoPull, { companyId: company, host: "rival.com", operationId: "ranking_history" }))
      .toMatchObject({ ok: true, reused: true });
    const queued = await t.run(async (ctx) => await ctx.db.query("seoDataPulls").collect());
    expect(queued.map((pull) => pull.operationId).sort()).toEqual(["backlinks_history", "ranking_history"]);
  });

  test("an invented data type is refused rather than sent", async () => {
    const t = harness();
    const company = await seedCompany(t, "Ronins Agency");
    await hold(t, company, await seedWebsite(t, "ourshop.com"));

    // A hallucinated operation name must cost nothing. The registry refuses it
    // here, before any request is built.
    await expect(t.mutation(internal.seoTools.requestSeoPull, {
      companyId: company,
      host: "ourshop.com",
      operationId: "serp_google_imaginary",
    })).rejects.toThrow(/no operation called/);
  });
});

describe("starting a collection run", () => {
  test("a second run while one is under way is refused", async () => {
    const t = harness();
    const company = await seedCompany(t, "Ronins Agency");

    const first = await t.mutation(internal.seoTools.startSeoCollection, {
      companyId: company,
      trigger: "MANUAL",
    });
    const second = await t.mutation(internal.seoTools.startSeoCollection, {
      companyId: company,
      trigger: "MANUAL",
    });

    // Two open cycles would plan the same work, and the only thing between
    // that and a doubled bill would be the idempotency key — which is a safety
    // net, not a plan.
    expect(first.ok).toBe(true);
    expect(second.ok).toBe(false);
    expect(second.cycleId).toBe(first.cycleId);
  });

  test("a finished run does not block the next one", async () => {
    const t = harness();
    const company = await seedCompany(t, "Ronins Agency");

    const first = await t.mutation(internal.seoTools.startSeoCollection, {
      companyId: company,
      trigger: "MANUAL",
    });
    await t.run(async (ctx) => {
      await ctx.db.patch(first.cycleId as Id<"seoCollectionCycles">, { status: "DONE" });
    });

    const second = await t.mutation(internal.seoTools.startSeoCollection, {
      companyId: company,
      trigger: "SCHEDULE",
    });

    expect(second.ok).toBe(true);
    expect(second.cycleId).not.toBe(first.cycleId);
  });
});
