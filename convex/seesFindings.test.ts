import { convexTest } from "convex-test";
import { describe, expect, test } from "vitest";
import { internal } from "./_generated/api";
import schema from "./schema";

/**
 * Every Decision Jev answered by name (the eye's checks, Topical Authority's sort and checks, the map's and the
 * report's) asks Google's judgment model since 16 December 2026: Google alone, so Jev is never picked, even switched on.
 */
const harness = () => convexTest(schema, import.meta.glob("./**/*.*s"));

async function seed(t: ReturnType<typeof harness>, judgeOn: boolean) {
  await t.run(async (ctx) => {
    const now = Date.now();
    for (const [providerKey, displayName] of [["typesafe", "TypeSafe"], ["google-decisions", "Google judgment"]]) {
      await ctx.db.insert("aiProviders", { providerKey, displayName, isEnabled: true, authMode: "environment", status: "healthy", createdAt: now, updatedAt: now });
    }
    await ctx.db.insert("aiModels", { modelId: "typesafe:jev-latest", providerKey: "typesafe", providerModelId: "jev-latest", displayName: "Jev Latest", isEnabled: true, isDefault: true, capabilities: ["decision"], supportedUseCases: ["decision"], lastSyncedAt: now });
    await ctx.db.insert("aiModels", { modelId: "google-decisions:judge-model", providerKey: "google-decisions", providerModelId: "judge-model", displayName: "Judge model", isEnabled: judgeOn, isDefault: false, capabilities: ["decision"], supportedUseCases: ["decision"], lastSyncedAt: now });
  });
}

describe("the judge's model", () => {
  test("is Google's, even with Jev switched on and marked first", async () => {
    const t = harness();
    await seed(t, true);
    expect(await t.query(internal.seesFindings.seesJudgeModelInternal, {})).toMatchObject({ providerKey: "google-decisions", providerModelId: "judge-model" });
  });

  test("is none when Google's is switched off: Jev isn't asked in its place", async () => {
    const t = harness();
    await seed(t, false);
    expect(await t.query(internal.seesFindings.seesJudgeModelInternal, {})).toBeNull();
  });
});
