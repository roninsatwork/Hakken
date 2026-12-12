import path from "path";
import { describe, expect, test } from "vitest";
import { readRepoFile, relativePath, repoRoot, walkFiles } from "./test/driftUtils";

/**
 * Advice only through the eye (Anthony, 12 December 2026: "what to do should never exist on the page, its an ask hakken
 * task only", "so we dont pay upfront for it its always on demand and cached", "no advice on screens on the user frontend
 * only through the eye", then "Just remove them from all the pages and wire into the eye"). The plan is
 * docs/plans/active/advice-in-ask-hakken-2026-12-12.md.
 *
 * - No line a client's screen reads is an advice heading: What to do, What the page needs, What to change, Next steps, a
 *   reply you can post, What it means for you, How it gets fixed, Worth it. Only the eye's own panel
 *   (`ui.hakkenSees.advice`) and the platform's Admin may carry them.
 * - Nothing writes advice in advance: the savers of What to do, a page's brief and a review's reply are called only by the
 *   eye's writer (`convex/seesAdviceActions.ts`), filing reviews drafts no reply, the monthly report's summary ends with
 *   no steps, and the Reading room's collector writes no meaning.
 */

const ADVICE_HEADING = /^(what to do( first| next)?|what the page needs|what to change|next steps?|what it means for you|a reply you can post|how it gets fixed|worth it|what to fix|suggested reply)\b/i;
/** Where an advice heading may be: the eye's panel, and Admin, which no client sees. */
const MAY_SAY = [/^ui\.hakkenSees\.advice\./, /^admin\./];

function lines(value: unknown, at: string[] = []): Array<[string, string]> {
  if (typeof value === "string") return [[at.join("."), value]];
  if (value && typeof value === "object") return Object.entries(value).flatMap(([key, inner]) => lines(inner, [...at, key]));
  return [];
}

const convexFiles = () => walkFiles(path.join(repoRoot, "convex"), new Set([".ts"]))
  .map((file) => relativePath(file))
  .filter((file) => !file.includes("/_generated/") && !/\.test\.ts$/.test(file));

/** Each call of an internal function, with the arguments it passes, as written. */
function callsOf(name: string): Array<{ file: string; args: string }> {
  const call = new RegExp(`internal\\.[A-Za-z]+\\.${name},\\s*(\\{[^;]*?\\})\\s*\\)`, "g");
  return convexFiles().flatMap((file) => Array.from(readRepoFile(file).matchAll(call), (match) => ({ file, args: match[1] })));
}

describe("advice is on no screen, only in the eye", () => {
  // The Italian file follows the English one key for key (translation-parity-drift), so the English headings are the check.
  test("no line a client's screen reads is an advice heading", () => {
    const found = lines(JSON.parse(readRepoFile("messages/en.json")))
      .filter(([key, text]) => ADVICE_HEADING.test(text.trim()) && !MAY_SAY.some((may) => may.test(key)))
      .map(([key, text]) => `${key}: ${text}`);
    expect(found, "Take the advice off the screen and have the eye write it when pressed (advice-in-ask-hakken-2026-12-12.md).").toEqual([]);
  });
});

describe("nothing writes advice in advance", () => {
  test("What to do and a page's brief are saved only by the eye's writer", () => {
    const advice = callsOf("saveGroupAdviceInternal").filter((one) => /\b(steps|stand)\b\s*[:,}]/.test(one.args) && one.file !== "convex/seesAdviceActions.ts");
    const briefs = callsOf("saveBriefsInternal").filter((one) => one.file !== "convex/seesAdviceActions.ts");
    expect([...advice, ...briefs].map((one) => one.file), "Only a press on the eye writes advice.").toEqual([]);
  });

  test("a review's reply is drafted only on a press, never as reviews are filed", () => {
    const callers = convexFiles().filter((file) => file !== "convex/reviewReplyActions.ts" && /\bdraftReply\(|internal\.reviewReplyActions\.|from "\.\/reviewReplyActions"/.test(readRepoFile(file)));
    expect(callers).toEqual(["convex/seesAdviceActions.ts"]);
    expect(readRepoFile("convex/localReviews.ts")).not.toMatch(/reviewReplyActions|draftRepl/);
  });

  test("the monthly report's summary ends with no steps", () => {
    expect(readRepoFile("convex/utils/seoReportPoints.ts")).not.toMatch(/\bnext\??:/);
    expect(readRepoFile("convex/utils/seoReportSummary.ts")).not.toMatch(/"next" ids|startsWith\("next"\)/);
  });

  test("the Reading room's collector writes no meaning for a story", () => {
    expect(readRepoFile("convex/newsCollectorRun.ts")).not.toMatch(/"meaning"/);
  });
});
