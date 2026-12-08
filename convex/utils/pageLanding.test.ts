import { beforeEach, describe, expect, test, vi } from "vitest";

/**
 * Where an address lands, without reading the page (8 December 2026): each redirect followed under the platform's
 * guard, the page never downloaded.
 */

const answers = new Map<string, { status: number; location?: string }>();
const asked: string[] = [];

vi.mock("./safeWorkflowHttp", () => ({
  assertWorkflowTargetResolvesPublicly: async (url: string) => {
    if (url.includes("internal")) throw new Error("SSRF Prevention: Action Node hostname resolved to a restricted address.");
    return [{ address: "203.0.113.5" }];
  },
  fetchPinnedAddress: async (url: string) => {
    asked.push(url);
    const answer = answers.get(url);
    if (!answer) throw new Error("connection reset");
    return new Response(null, { status: answer.status, headers: answer.location ? { location: answer.location } : {} });
  },
}));

const { whereItLands, LANDING_REDIRECTS } = await import("./pageLanding");

beforeEach(() => {
  answers.clear();
  asked.length = 0;
});

describe("where an address lands", () => {
  test("follows each redirect to the page it ends on", async () => {
    answers.set("https://pixelfield.co.uk/web-design-leeds/", { status: 301, location: "/web-design-london/" });
    answers.set("https://pixelfield.co.uk/web-design-london/", { status: 200 });
    expect(await whereItLands("https://pixelfield.co.uk/web-design-leeds/")).toEqual({ landedUrl: "https://pixelfield.co.uk/web-design-london/", code: 200 });
  });

  test("a page that answers lands on itself, a missing one too", async () => {
    answers.set("https://ronins.co.uk/apps/", { status: 200 });
    answers.set("https://ronins.co.uk/gone/", { status: 404 });
    expect(await whereItLands("https://ronins.co.uk/apps/")).toEqual({ landedUrl: "https://ronins.co.uk/apps/", code: 200 });
    expect(await whereItLands("https://ronins.co.uk/gone/")).toEqual({ landedUrl: "https://ronins.co.uk/gone/", code: 404 });
  });

  test("stops after the most redirects it follows", async () => {
    for (let at = 0; at <= LANDING_REDIRECTS + 2; at += 1) answers.set(`https://loop.co.uk/${at}`, { status: 302, location: `/${at + 1}` });
    expect(await whereItLands("https://loop.co.uk/0")).toEqual({ landedUrl: `https://loop.co.uk/${LANDING_REDIRECTS}`, code: 302 });
    expect(asked).toHaveLength(LANDING_REDIRECTS + 1);
  });

  test("says why when it can't check, and never reaches a private address", async () => {
    expect(await whereItLands("https://internal.example/")).toEqual({ problem: "REFUSED" });
    expect(await whereItLands("https://down.co.uk/")).toEqual({ problem: "FAILED" });
    expect(await whereItLands("not an address")).toEqual({ problem: "NOT_AN_ADDRESS" });
    expect(await whereItLands("ftp://files.co.uk/")).toEqual({ problem: "NOT_A_WEB_PAGE" });
    expect(asked).toEqual(["https://down.co.uk/"]);
  });
});
