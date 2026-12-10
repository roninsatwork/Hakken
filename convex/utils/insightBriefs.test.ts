import { describe, expect, test } from "vitest";
import { INSIGHTS_ROLES } from "./agentRoles";
import { EARLIER_BRIEFS, INSIGHT_BRIEFS, briefFor, fixedRulesFor } from "./insightBriefs";
import { FINDINGS_FORMAT, GROUND_RULES, STRATEGY_FORMAT } from "./insightTeam";

/**
 * Each Insights agent's job and brief, readable and refinable on its
 * Instructions page, with the fixed rules shown beside them (12 Oct 2026).
 */

describe("an Insights agent's brief", () => {
  test("every agent has a job, and every agent but the Editor a brief", () => {
    for (const role of INSIGHTS_ROLES) {
      expect(INSIGHT_BRIEFS[role].job.length).toBeGreaterThan(40);
      if (role !== "INSIGHTS_EDITOR") expect(INSIGHT_BRIEFS[role].brief.length).toBeGreaterThan(40);
    }
    expect(INSIGHT_BRIEFS.INSIGHTS_EDITOR.brief).toBe("");
  });

  test("the run uses the brief saved on the page, Hakken's own while it is blank", () => {
    expect(briefFor("INSIGHTS_SEARCH", "Look harder at local searches.")).toBe("Look harder at local searches.");
    expect(briefFor("INSIGHTS_SEARCH", "  ")).toBe(INSIGHT_BRIEFS.INSIGHTS_SEARCH.brief);
    expect(briefFor("INSIGHTS_SEARCH", undefined)).toBe(INSIGHT_BRIEFS.INSIGHTS_SEARCH.brief);
  });

  test("the Head of Strategy weighs last month as well as last year", () => {
    expect(INSIGHT_BRIEFS.INSIGHTS_HEAD_OF_STRATEGY.brief).toMatch(/against the month before/);
    expect(INSIGHT_BRIEFS.INSIGHTS_HEAD_OF_STRATEGY.brief).toMatch(/same period a year ago/);
    expect(EARLIER_BRIEFS.INSIGHTS_HEAD_OF_STRATEGY).not.toContain(INSIGHT_BRIEFS.INSIGHTS_HEAD_OF_STRATEGY.brief);
  });

  test("the SEO Report Agent gathers, and Ask Hakken's Head of Strategy writes the summary (ask-hakken-one-team-plan-2026-12-08.md)", () => {
    expect(INSIGHT_BRIEFS.INSIGHTS_SEO_REPORT.brief).toMatch(/You write nothing/);
    expect(fixedRulesFor("INSIGHTS_SEO_REPORT")).toEqual([]);
    const head = fixedRulesFor("INSIGHTS_HEAD_OF_STRATEGY").find((rule) => rule.part === "seoReport")?.text ?? "";
    expect(head).toContain("The points have been picked and checked for you");
    expect(head).toContain("Say only what a paragraph's own points say");
    // Its briefs from when it wrote the summary, saved word for word, take the new one.
    expect(EARLIER_BRIEFS.INSIGHTS_SEO_REPORT).toHaveLength(2);
    // The 8 December wording, word for word as it was saved.
    expect(EARLIER_BRIEFS.INSIGHTS_SEO_REPORT?.[0]).toBe([
      "You are the SEO Report Agent: the agency account director who writes the month's SEO report for a business owner.",
      "Start with what matters most to the business: more or fewer people finding the website, and more or fewer of them getting in touch or buying.",
      "Say why it happened where the figures show it: a Google core update, pages that rose or fell, searches won or lost, AI assistants naming the website more or less.",
      "Set the website against its tracked websites where the leaderboards show a change.",
      "Pick the few figures that matter and say what each means for the business. Never list figures.",
      "End with what to do next on the website itself, in plain words.",
      "Write for the business owner at a reading age of 12: short sentences and plain words.",
    ].join("\n"));
    expect(EARLIER_BRIEFS.INSIGHTS_SEO_REPORT?.[1]).toMatch(/naming the page or part of the report/);
    expect(EARLIER_BRIEFS.INSIGHTS_SEO_REPORT).not.toContain(INSIGHT_BRIEFS.INSIGHTS_SEO_REPORT.brief);
  });

  test("what stays fixed: the ground rules and the shape of each answer, never the thinking", () => {
    const strategy = fixedRulesFor("INSIGHTS_HEAD_OF_STRATEGY").map((rule) => rule.text);
    expect(strategy).toEqual(expect.arrayContaining([GROUND_RULES, FINDINGS_FORMAT, STRATEGY_FORMAT]));
    for (const text of strategy) expect(text).not.toContain("Connect findings that share one cause");
    // Both write a key topic's What to do: the specialist finds, the Head of Strategy words it.
    for (const role of ["INSIGHTS_HEAD_OF_STRATEGY", "INSIGHTS_TOPICAL_AUTHORITY"] as const) expect(fixedRulesFor(role).map((rule) => rule.part)).toContain("topicSteps");
    expect(fixedRulesFor("INSIGHTS_EDITOR").map((rule) => rule.part)).toEqual(["editor"]);
    expect(fixedRulesFor("INSIGHTS_CONVERSION").map((rule) => rule.part)).toContain("review");
  });
});
