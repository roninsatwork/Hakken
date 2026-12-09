import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";
import { readingAge as scriptAge } from "../../scripts/reading-age.mjs";
import { styleFaults } from "../../scripts/word-style.mjs";
import { readingAge, writingFaults } from "./writingRules";

/** Every string in the English dictionary: the lines the screens' own checks were written against. */
function lines(): string[] {
  const out: string[] = [];
  const walk = (node: unknown) => {
    if (typeof node === "string") out.push(node);
    else if (node && typeof node === "object") for (const value of Object.values(node)) walk(value);
  };
  walk(JSON.parse(readFileSync(path.join(process.cwd(), "messages/en.json"), "utf8")));
  return out;
}

const SAME_RULES = new Set(["named-month", "colon", "dash", "em-dash", "oxford-comma", "hakken"]);

describe("the run-time copy of the writing rules", () => {
  test("finds the same faults as the screens' check on every line of the English dictionary", () => {
    const differ: string[] = [];
    for (const line of lines()) {
      const theirs = (styleFaults(line) as Array<{ rule: string }>).map((fault) => fault.rule).filter((rule) => SAME_RULES.has(rule)).sort();
      const ours = writingFaults(line).map((fault) => fault.rule).filter((rule) => rule !== "reading-age").sort();
      if (theirs.join() !== ours.join()) differ.push(line);
    }
    expect(differ).toEqual([]);
  });

  test("an address that ends a sentence keeps the two sentences apart", () => {
    const two = "They rank with rival.uk/blog/web-app-guide. Make a new page for it.";
    expect(readingAge(two)).toBeCloseTo(readingAge("They rank with. Make a new page for it.") as number, 5);
    expect(readingAge(two)).toBe(scriptAge(two));
  });

  test("measures the same reading age as the screens' check", () => {
    for (const line of lines().slice(0, 2_000)) expect(readingAge(line)).toBe(scriptAge(line));
  });

  test("catches what the review's writer must never do", () => {
    const rules = (text: string) => writingFaults(text).map((fault) => fault.rule);
    expect(rules("Your blog brings clicks — and sales.")).toContain("em-dash");
    expect(rules("Door handles, hinges, and locks sell most.")).toContain("oxford-comma");
    expect(rules("Clicks fell against the month before, as Google moved.")).toContain("named-month");
    expect(rules("Hakken found that these two pages share a keyword.")).toContain("hakken");
    expect(rules("Notwithstanding considerable diversification, comprehensive categorisation necessitates substantial organisational restructuring today.")).toContain("reading-age");
    expect(rules("Your Hinges page sits at position 10 for hinges.")).toEqual([]);
  });
});
