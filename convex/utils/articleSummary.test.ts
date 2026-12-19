import { describe, expect, test, vi } from "vitest";
import { readingAge as scriptAge } from "../../scripts/reading-age.mjs";
import {
  ARTICLE_SUMMARY_ASKS,
  ARTICLE_SUMMARY_INSTRUCTIONS,
  articleSummaryPrompt,
  checkArticleSummary,
  writeArticleSummary,
} from "./articleSummary";

/** Jono Alderson's "Why should you win?" as dev saved it on 17 December 2026: age 20.4, a colon and a list comma. */
const SAVED_JONO =
  "Standard SEO checklists no longer guarantee success when every competitor is following the same playbook. This article presents a framework for organic growth built on four compounding elements: reliable technology, genuinely useful resources, a trusted brand, and a great experience for everyone who interacts with you. By backing these up with strong internal processes and focusing on specific market contexts, businesses can build lasting advantages that make them worth choosing in both search engines and AI platforms.";
/** The same article in the house style, as Anthony saw it on the Dashboard canvas. */
const CANVAS_JONO =
  "The usual SEO checklist no longer wins, because your rivals follow it too. Jono Alderson says four things matter, and each makes the others stronger. They are a website that works, pages that really help, a brand people trust and a good experience for everyone who deals with you. Do them well, and search engines and AI assistants have a reason to pick you.";
/** Niko Alho's topical authority guide as dev saved it: an em dash. */
const SAVED_NIKO =
  "This guide frames topical authority as a way to organize a site around one subject using pillar pages, intent-based supporting pages, internal links, and original proof. Since Google and AI engines do not publish a topical authority score, the author advises tracking six separate layers—such as intent coverage, link health, query spread, and freshness—rather than chasing one tool metric. The article also explains how focused clusters help in AI search, where answer engines run related follow-up queries to find citations.";
/** Plain, and a little over 12: kept after the last ask, never before. */
const A_LITTLE_OVER =
  "Google now checks how useful each page is to the people who visit it. Pages that only repeat what other websites already say can pull a whole website down in the results.";
/** In the house style, well under 12. */
const PLAIN =
  "Google now checks how useful each page is to the people who read it. Pages that repeat what other websites say can pull a whole website down.";

const ARTICLE = { title: "Why should you win? A framework for modern SEO", publication: "Jono Alderson", words: "The article's words." };
const reply = (summary: string) => JSON.stringify({ summary });

describe("a Reading room summary in the house style", () => {
  test("the writer is told the house rules", () => {
    expect(ARTICLE_SUMMARY_INSTRUCTIONS).toContain("reading age of 12");
    expect(ARTICLE_SUMMARY_INSTRUCTIONS).toContain("Never join two ideas with a colon, a semicolon or a dash");
    expect(ARTICLE_SUMMARY_INSTRUCTIONS).toContain("Never use an em dash");
    expect(ARTICLE_SUMMARY_INSTRUCTIONS).toContain("Never put a comma before the \"and\" or \"or\" that ends a list");
    expect(ARTICLE_SUMMARY_INSTRUCTIONS).toContain("Never copy or quote");
  });

  test("Jono Alderson's saved summary fails: age 20.4, a colon and the comma before the list's last \"and\"", () => {
    const checked = checkArticleSummary(SAVED_JONO);
    expect(checked.age).toBeCloseTo(scriptAge(SAVED_JONO) ?? Number.NaN, 5);
    expect(checked.age?.toFixed(1)).toBe("20.4");
    expect(checked.faults).toEqual([
      "A colon joins two ideas. Write two sentences.",
      "No comma before the \"and\" or \"or\" that ends a list.",
      expect.stringMatching(/^It reads at age 20\.5\. Its hardest sentence is "This article presents .*"\. Split it or use plainer words, for age 12\.$/),
    ]);
    expect(checked.soft).toBe(false);
  });

  test("the canvas version passes, its \", and\" joining two ideas in a sentence with one comma", () => {
    expect(checkArticleSummary(` ${CANVAS_JONO} `)).toEqual({ summary: CANVAS_JONO, age: expect.any(Number), faults: [], soft: false });
    expect(checkArticleSummary(CANVAS_JONO).age).toBeLessThanOrEqual(12);
  });

  test("an em dash, a long summary and an empty one each go back", () => {
    expect(checkArticleSummary(SAVED_NIKO).faults).toContain("No em dashes. Write two sentences, or use a comma.");
    expect(checkArticleSummary(`${PLAIN} `.repeat(5)).faults[0]).toMatch(/^It is \d+ characters long\. Keep it to 600 at most\.$/);
    expect(checkArticleSummary("  ").faults).toEqual(["There was no summary."]);
  });

  test("a summary a little over 12 and fine otherwise is soft: sent back, and kept only after the last ask", () => {
    const checked = checkArticleSummary(A_LITTLE_OVER);
    expect(checked.age).toBeGreaterThan(12);
    expect(checked.age).toBeLessThanOrEqual(14);
    expect(checked).toMatchObject({ soft: true, faults: [expect.stringMatching(/^It reads at age 12\.\d\./)] });
    expect(checkArticleSummary(PLAIN)).toMatchObject({ faults: [], soft: false });
  });

  test("the first ask is the article alone; a send-back adds the rules broken and the last summary", () => {
    expect(JSON.parse(articleSummaryPrompt(ARTICLE))).toEqual(ARTICLE);
    const again = articleSummaryPrompt(ARTICLE, { summary: SAVED_JONO, faults: ["A colon joins two ideas. Write two sentences."] });
    expect(again).toContain("Your last summary broke these rules:\n- A colon joins two ideas. Write two sentences.");
    expect(again).toContain(reply(SAVED_JONO));
  });
});

describe("writing the summary", () => {
  test("a summary over 12 goes back with what it broke, and the one that passes is kept", async () => {
    const ask = vi.fn().mockResolvedValueOnce(reply(SAVED_JONO)).mockResolvedValueOnce(reply(CANVAS_JONO));
    expect(await writeArticleSummary(ask, ARTICLE)).toEqual({ status: "written", summary: CANVAS_JONO });
    expect(ask.mock.calls.map((call) => call[1])).toEqual([false, true]);
    // Rounded up, so one just over 12 never reads as 12.0: 20.43 is said as 20.5.
    expect(ask.mock.calls[1][0]).toContain("It reads at age 20.5.");
    expect(ask.mock.calls[1][0]).toContain(reply(SAVED_JONO));
  });

  test("a summary that keeps every rule is asked for once", async () => {
    const ask = vi.fn().mockResolvedValue(reply(PLAIN));
    expect(await writeArticleSummary(ask, ARTICLE)).toEqual({ status: "written", summary: PLAIN });
    expect(ask).toHaveBeenCalledTimes(1);
  });

  test(`after ${ARTICLE_SUMMARY_ASKS} asks the closest to 12 is kept when it is only a little over, and nothing when a rule is still broken`, async () => {
    const soft = vi.fn().mockResolvedValueOnce(reply(SAVED_JONO)).mockResolvedValueOnce(reply(A_LITTLE_OVER)).mockResolvedValueOnce(reply(SAVED_NIKO));
    expect(await writeArticleSummary(soft, ARTICLE)).toEqual({ status: "written", summary: A_LITTLE_OVER });
    expect(soft).toHaveBeenCalledTimes(ARTICLE_SUMMARY_ASKS);

    const broken = vi.fn().mockResolvedValue(reply(SAVED_JONO));
    expect(await writeArticleSummary(broken, ARTICLE)).toEqual({ status: "failed" });
    expect(broken).toHaveBeenCalledTimes(ARTICLE_SUMMARY_ASKS);
  });

  test("an answer that isn't the JSON asked for is sent back as one, and counts as an ask", async () => {
    const ask = vi.fn().mockResolvedValueOnce("Sorry, I cannot help with that.").mockResolvedValueOnce(reply(PLAIN));
    expect(await writeArticleSummary(ask, ARTICLE)).toEqual({ status: "written", summary: PLAIN });
    expect(ask.mock.calls[1][0]).toContain("Your last answer was not a JSON object");
  });
});
