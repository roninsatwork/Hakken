import { describe, expect, test } from "vitest";
import { chatAnswerFaults, chatSentences, faultCount, figuresIn, unreadNumbers } from "./chatEditor";

/** The Editor's check on a chat answer's typed figures (ask-hakken-one-team-plan-2026-12-08.md, steps 3 and 4). */
describe("figuresIn", () => {
  test("reads numbers in JSON and numbers written in words", () => {
    expect(figuresIn({ clicks: 1234, rows: [{ ctr: 0.052 }, "1,890 impressions"] })).toEqual([1234, 0.052, 1890]);
  });

  test("stops at its limit on a huge read", () => {
    expect(figuresIn(Array.from({ length: 10_000 }, (_, index) => index)).length).toBe(4000);
  });
});

describe("unreadNumbers", () => {
  const read = [1234, 1890, 0.052, 412, 380, 96];

  test("a figure as read, or rounded as typed, stands", () => {
    expect(unreadNumbers("You got 1,234 clicks from 1,890 impressions.", read)).toEqual([]);
    expect(unreadNumbers("Your health score is 96 out of 100.", read)).toEqual([]);
    expect(unreadNumbers("About 1.2k clicks.", read)).toEqual([]);
  });

  test("a share in percent, a difference and a change between two figures stand", () => {
    expect(unreadNumbers("Your click rate was 5.2%.", read)).toEqual([]);
    expect(unreadNumbers("You got 412 clicks, 32 more than last month's 380.", read)).toEqual([]);
    expect(unreadNumbers("Clicks rose 8.4%, from 380 to 412.", read)).toEqual([]);
  });

  test("a number worked out only from figures the answer doesn't give is named", () => {
    // 32 is 412 less 380, but the answer gives neither: a run reads thousands of figures, and some two of them differ
    // by almost any number.
    expect(unreadNumbers("That's 32 more than last month.", read)).toEqual(["32"]);
    expect(unreadNumbers("Clicks rose 8.4%.", read)).toEqual(["8.4%"]);
  });

  test("dates, periods, list numbers and small counts aren't figures", () => {
    expect(unreadNumbers("From 4 November to 3 December 2026, over the last 30 days, 2 pages moved.", read)).toEqual([]);
    expect(unreadNumbers("1. Fix the page.\n2. Link to it.", read)).toEqual([]);
    expect(unreadNumbers("Your top 10 searches.", read)).toEqual([]);
  });

  test("a number no read holds is named, once", () => {
    expect(unreadNumbers("You got 1,500 clicks, and 1,500 is a lot. 777 came from Google.", read)).toEqual(["1,500", "777"]);
  });

  test("a number in a link's address isn't read", () => {
    expect(unreadNumbers("See [the page](https://example.com/blog/98765).", read)).toEqual([]);
  });
});

describe("chatAnswerFaults", () => {
  test("names the numbers no read holds and a plain-words fault", () => {
    const faults = chatAnswerFaults("You had 777 enquiries.", [1234]);
    expect(faults).toHaveLength(2);
    expect(faults[0]).toContain('"777"');
    expect(faults[1]).toMatch(/^It says "enquiries"/);
  });

  test("an answer that keeps every rule has none", () => {
    expect(chatAnswerFaults("You had 1,234 clicks.", [1234])).toEqual([]);
    expect(faultCount("You had 1,234 clicks.", [1234])).toBe(0);
  });

  test("counts each missing number and each fault", () => {
    expect(faultCount("You had 777 enquiries and 888 clicks.", [1234])).toBe(3);
  });
});

describe("chatSentences", () => {
  test("what to do is a step, the rest is what the figures show", () => {
    const { says, steps } = chatSentences("**Clicks fell by a third** in November.\n\n- Fix the title on your pricing page.\n- Then link to it from the blog.");
    expect(says).toEqual(["Clicks fell by a third in November."]);
    expect(steps).toEqual(["Fix the title on your pricing page.", "Then link to it from the blog."]);
  });

  test("skips scraps of under four words", () => {
    expect(chatSentences("Yes. Clicks rose in November overall.")).toEqual({ says: ["Clicks rose in November overall."], steps: [] });
  });
});
