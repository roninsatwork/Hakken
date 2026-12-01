import { describe, expect, test } from "vitest";
import { expectWords } from "@/src/test/seenWords";
import { featureRecordSees, movesSees } from "./google";

/**
 * What Hakken sees on the two screens left from Google results (discovery-detail-and-hakken-sees-plan.md §6): New and
 * lost, in Wins and losses' words, and one search feature. The section left on 30 November 2026
 * (google-results-removal-2026-11-30.md).
 */

describe("Wins and losses", () => {
  const row = (keyword: string, status: string, position: number | null, volume: number | null, day = "2026-10-08") => ({ keyword, status, position, volume, day });

  test("gained against lost at the newest check, the biggest loss and win", () => {
    const box = movesSees([
      row("web design surrey", "UP", 3, 1300), row("website cost", "DOWN", 18, 2900), row("seo", "LOST", null, 900),
      row("new one", "NEW", 40, 50), row("older", "DOWN", 30, 99999, "2026-09-01"),
    ], "2026-10-08");
    expect(box.says).toEqual([{ code: "winsLosses", a: 2, b: 2 }, { code: "biggestLoss", text: "website cost", a: 18, b: 2900 }, { code: "biggestWin", text: "web design surrey", a: 3, b: 1300 }]);
    expect(box.steps).toEqual([
      { code: "seeLoss", text: "website cost", link: "seeSearch", to: { record: "keyword", key: "website cost" } },
      { code: "seeWin", text: "web design surrey", link: "seeSearch", to: { record: "keyword", key: "web design surrey" } },
    ]);
    expectWords("googleMoves", box);
  });

  test("a search gone; nothing moved", () => {
    const box = movesSees([row("seo", "LOST", null, 900)], "2026-10-08");
    expect(box.says).toEqual([{ code: "winsLosses", a: 0, b: 1 }, { code: "biggestLost", text: "seo", a: 900 }]);
    expectWords("googleMoves", box);
    expect(movesSees([row("a", "UP", 3, 1)], "")).toEqual({ says: [{ code: "noMoves" }], steps: [] });
  });
});

describe("One search feature", () => {
  test("in it on how many, and the biggest search you are not in it on", () => {
    const box = featureRecordSees([{ keyword: "a", position: 1, volume: 10 }, { keyword: "b", position: null, volume: 900 }, { keyword: "c", position: null, volume: null }]);
    expect(box).toEqual({
      says: [{ code: "inIt", a: 1, b: 3 }, { code: "biggestOut", text: "b", a: 900 }],
      steps: [{ code: "seeSearch", text: "b", link: "seeSearch", to: { record: "keyword", key: "b" } }],
    });
    expectWords("googleFeature", box);
    expect(featureRecordSees([]).says).toEqual([{ code: "none" }]);
  });
});
