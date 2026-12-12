import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import schema from "./schema";
import { generateTextWithResolvedModel } from "./aiProviderRegistry";
import { gatherInstructions } from "./assistantKnowledge";
import { writeReviews } from "./localReviews";
import { finishScheduled } from "@/src/test/finishScheduled";
import { useFixedDay } from "@/src/test/realTime";
import { adviceTargetOf } from "./utils/sees/advice";
import { seesPath } from "./utils/seesAsk";

/**
 * A reply to one of your reviews, written only when the eye is pressed on the review's page (advice-in-ask-hakken-2026-
 * 12-12.md; Anthony, 12 December 2026: "Reply in the eye"). Until then every review filed had its reply drafted in advance.
 * The first press writes it in your voice, keeps it for the website and charges once; the next press, by anyone, shows it
 * free. The model is stubbed: nothing here is paid for.
 */
vi.mock("./aiProviderRegistry", async (importOriginal) => ({ ...(await importOriginal<typeof import("./aiProviderRegistry")>()), generateTextWithResolvedModel: vi.fn() }));
vi.mock("./assistantKnowledge", async (importOriginal) => ({ ...(await importOriginal<typeof import("./assistantKnowledge")>()), gatherInstructions: vi.fn() }));

const harness = () => convexTest(schema, import.meta.glob("./**/*.*s"));
type Harness = ReturnType<typeof harness>;
const [generated, gathered] = [vi.mocked(generateTextWithResolvedModel), vi.mocked(gatherInstructions)];
const REPLY = "Thank you, Jake. We're glad the new website works so well for you.";

beforeEach(() => {
  useFixedDay("2026-12-12");
  generated.mockReset().mockResolvedValue({ text: ` ${REPLY} `, inputTokens: 300, outputTokens: 40 } as never);
  gathered.mockReset().mockResolvedValue({ systemInstruction: "You reply for Ours." } as never);
});
afterEach(() => vi.useRealTimers());

async function seeded(t: Harness) {
  return await t.run(async (ctx) => {
    const now = Date.now();
    const companyId = await ctx.db.insert("companies", { name: "Ours", createdAt: now });
    const userId = await ctx.db.insert("users", { name: "User", email: "user@ours.test", role: "USER", companyId, createdAt: now });
    const otherId = await ctx.db.insert("users", { name: "Other", email: "other@ours.test", role: "USER", companyId, createdAt: now });
    const websiteId = await ctx.db.insert("websites", { host: "ours.example", displayHost: "ours.example", firstSeenAt: now });
    const siteId = await ctx.db.insert("companyWebsites", { companyId, websiteId, relationship: "OWNED", locationCode: 2826, createdAt: now });
    await ctx.db.insert("aiModels", { modelId: "model-test", providerKey: "google", providerModelId: "model-test", displayName: "Test", isEnabled: true, isDefault: true, status: "ACTIVE", supportedUseCases: ["chat", "agent"], lastSyncedAt: now, standardInputCostBelow200k: 4, outputResponseCost: 15 });
    const listingId = await ctx.db.insert("listings", { source: "GOOGLE", key: "b1", name: "Ours Ltd", town: "Leeds", point: "53.8,-1.5", latitude: 53.8, longitude: -1.5, seenAt: now });
    await ctx.db.insert("holdListings", { companyWebsiteId: siteId, companyId, listingId, role: "OWN", addedFrom: "HAND", createdAt: now });
    await writeReviews(ctx, listingId, [
      { id: "r1", day: "2026-12-01", stars: 5, text: "The new website works so well.", name: "Jake Liddell" },
      { id: "r2", day: "2026-11-01", stars: 4, text: "Good team.", name: "Sam", replyDay: "2026-11-02" },
      { id: "r3", day: "2026-10-01", stars: 5 },
    ]);
    return { userId, otherId, siteId, listingId };
  });
}

const reviewPath = (siteId: string, review: string) => seesPath(`/app/sites/${siteId}/reviews/review`, `?review=${review}&from=reviews`);
const press = (siteId: Id<"companyWebsites">, review: string) => ({
  siteId, screen: "visibility.review", about: "", path: reviewPath(siteId, review), period: "", country: "", device: "",
  facts: [], links: [], data: { stars: 5 },
});
const charges = (t: Harness) => t.run(async (ctx) => (await ctx.db.query("creditCharges").collect()).filter((charge) => charge.kind === "sees").length);

describe("a review's reply, written when the eye is pressed", () => {
  test("the review's page is the reply's, by the review its address names, and each review keeps its own", () => {
    expect(reviewPath("s1", "l1:r1")).toBe("/app/sites/s1/reviews/review?review=l1%3Ar1");
    expect(adviceTargetOf("visibility.review", reviewPath("s1", "l1:r1"))).toEqual({ kind: "REVIEW", review: "l1:r1" });
    expect(adviceTargetOf("visibility.reviews", "/app/sites/s1/reviews")).toBeNull();
  });

  test("the first press writes and keeps it and charges once; the next press, by anyone, shows it free", async () => {
    const t = harness();
    const { userId, otherId, siteId, listingId } = await seeded(t);
    const user = t.withIdentity({ subject: userId });
    const pressed = await user.mutation(api.seesAsk.askSees, press(siteId, `${listingId}:r1`));
    expect(pressed.status).toBe("RESEARCHING");
    await finishScheduled(t);
    expect(await user.query(api.seesAsk.seesAnswer, { siteId, key: pressed.key })).toMatchObject({ status: "WRITTEN", advice: { kind: "REPLY", text: REPLY } });
    // What the replier was given: the review's words, its stars and the reviewer's first name only.
    expect(JSON.parse((generated.mock.calls[0]?.[0].contents[0] as { text: string }).text)).toMatchObject({ business: "Ours Ltd", review: { stars: 5, reviewer: "Jake", words: "The new website works so well." } });
    const kept = await t.run(async (ctx) => await ctx.db.query("reviewReplyDrafts").withIndex("by_hold_review", (q) => q.eq("companyWebsiteId", siteId).eq("reviewId", "r1")).first());
    expect(kept?.text).toBe(REPLY);
    expect(await charges(t)).toBe(1);

    const other = t.withIdentity({ subject: otherId });
    const again = await other.mutation(api.seesAsk.askSees, press(siteId, `${listingId}:r1`));
    expect(again.status).toBe("WRITTEN");
    expect(await other.query(api.seesAsk.seesAnswer, { siteId, key: again.key })).toMatchObject({ advice: { kind: "REPLY", text: REPLY } });
    expect(generated).toHaveBeenCalledTimes(1);
    expect(await charges(t)).toBe(1);
  });

  test("a review answered already, or with stars only, gets no reply written", async () => {
    const t = harness();
    const { userId, siteId, listingId } = await seeded(t);
    const user = t.withIdentity({ subject: userId });
    for (const review of ["r2", "r3"]) {
      // The eye's usual answer, which needs the Head of Strategy: with none here, nothing is written at all.
      expect((await user.mutation(api.seesAsk.askSees, press(siteId, `${listingId}:${review}`))).status).toBe("FAILED");
    }
    expect(generated).not.toHaveBeenCalled();
  });
});
