import { describe, expect, test } from "vitest";
import type { Advice, Brief } from "./topicalAuthority";
import { applyPlain, checkPlain, hardLines, plainFaults, plainPrompt, type HardLine } from "./topicPlain";

// A paragraph as the first build wrote it (6 December 2026), over age 12, and a plain one.
const HARD = "Your website's comprehensive service page demonstrates considerable topical relevance throughout numerous competitive categories. Consequently, substantial improvements necessitate systematically reorganising /web-design/ around \"web design agency\" with 140 monthly searches. Additionally, kyan.com's equivalent page consistently outperforms yours internationally. Prioritise strengthening informational subsections immediately.";
const PLAIN = "Your main page ranks for many searches about web design. Build /web-design/ round \"web design agency\", which gets 140 searches a month. Put the search in the title and the first lines. Kyan's page is placed above yours for it.";

const advice: Advice = {
  stand: [HARD],
  steps: [{ title: "Fix the page", page: "p1", paragraphs: [PLAIN, HARD] }],
  pages: [{ page: "p1", path: "/web-design/", target: "web design agency", why: "Short and plain." }],
};
const briefs: Brief[] = [{ for: "p1", path: "/web-design/", steps: [{ title: "Start here", paragraphs: [HARD] }] }];

describe("plainer words for lines too hard to read", () => {
  test("only the lines over age 12 are asked for, named as their checks name them", () => {
    const lines = hardLines(advice, briefs);
    expect(lines.map((line) => line.where)).toEqual(["Where you stand, paragraph 1", "Step 1, paragraph 2", "p1, step 1, paragraph 1"]);
    expect(lines.map((line) => line.id)).toEqual(["L1", "L2", "L3"]);
    expect(plainPrompt(lines)).toContain(`L1 (paragraph): ${HARD}`);
  });

  test("a rewrite is kept only with the same figures, pages and searches, and read at 12 or under", () => {
    const line: HardLine = { id: "L1", where: "Step 1, paragraph 2", text: HARD, paragraph: true };
    expect(plainFaults(line, PLAIN)).toEqual([]);
    expect(plainFaults(line, PLAIN.replace("140", "150"))).toContain("L1 changed its figures.");
    expect(plainFaults(line, PLAIN.replace("/web-design/", "/design/"))).toContain("L1 changed its page addresses.");
    expect(plainFaults(line, PLAIN.replace("\"web design agency\"", "\"web agency\""))).toContain("L1 changed its searches in quote marks.");
    expect(plainFaults(line, "Build /web-design/ round \"web design agency\", with 140 searches a month.")).toContain("L1 has 1 sentences.");
    expect(plainFaults(line, HARD).some((fault) => fault.startsWith("L1 still reads at age"))).toBe(true);
  });

  test("the answer's good rewrites are kept and the rest left as they were", () => {
    const lines = hardLines(advice, briefs);
    const checked = checkPlain({ lines: [{ id: "L1", text: PLAIN }, { id: "L2", text: PLAIN.replace("140", "9") }, { id: "L9", text: PLAIN }] }, lines);
    expect([...checked.kept.keys()]).toEqual(["L1"]);
    expect(checked.faults).toEqual(["L2 changed its figures."]);
    expect(checkPlain({}, lines).faults).toEqual(["The answer has no lines list."]);
  });

  test("each kept rewrite goes in its own place, and its reading age leaves the faults", () => {
    const lines = hardLines(advice, briefs);
    const out = applyPlain({
      advice, briefs,
      adviceFaults: ["Where you stand, paragraph 1 reads at age 16.0: make it 12 or under.", "Step 1, paragraph 2 reads at age 16.0: make it 12 or under.", "Step 3 is about a page id that isn't held: p9."],
      briefFaults: ["p1, step 1, paragraph 1 reads at age 16.0: make it 12 or under."],
    }, lines, new Map([["L1", PLAIN], ["L3", PLAIN]]));
    expect(out.fixed).toBe(2);
    expect(out.advice?.stand).toEqual([PLAIN]);
    expect(out.advice?.steps[0]?.paragraphs).toEqual([PLAIN, HARD]);
    expect(out.briefs[0]?.steps[0]?.paragraphs).toEqual([PLAIN]);
    expect(out.adviceFaults).toEqual(["Step 1, paragraph 2 reads at age 16.0: make it 12 or under.", "Step 3 is about a page id that isn't held: p9."]);
    expect(out.briefFaults).toEqual([]);
  });
});
