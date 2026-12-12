import { describe, expect, it } from "vitest";
import { isBusy, samePage } from "./topicalAuthority";

/**
 * The Topical Authority specialist's shared checks. Its topic map, advice and briefs went with the topic pages on 9
 * December 2026; a key topic's What to do, written when the eye is pressed, is tested in `topicTeamAdvice.test.ts`.
 */

describe("a page's address", () => {
  it("is one page with or without its closing slash", () => {
    expect(samePage("/apps")).toBe("/apps/");
    expect(samePage("/apps/")).toBe("/apps/");
    expect(samePage("/apps//")).toBe("/apps/");
  });
});

describe("an AI too busy to answer", () => {
  it("is waited for, never counted as an answer that broke the rules", () => {
    // The words Google's Vertex sent on 6 December 2026, when a topic's map failed as though it had broken the rules.
    expect(isBusy(new Error('{"error":{"code":429,"message":"Resource exhausted. Please try again later.","status":"RESOURCE_EXHAUSTED"}}'))).toBe(true);
    expect(isBusy({ status: 503, message: "Service unavailable" })).toBe(true);
    expect(isBusy(new Error("The answer has no steps."))).toBe(false);
    expect(isBusy({ status: 400, message: "Bad request" })).toBe(false);
  });
});
