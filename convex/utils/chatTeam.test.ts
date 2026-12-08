import { describe, expect, test } from "vitest";
import { CHAT_TEAM_RULES, chatTeamSection, teamRoleFor } from "./chatTeam";

/** Who answers a question typed into Ask Hakken (ask-hakken-one-team-plan-2026-12-08.md, step 4; A1, the quick path). */
describe("teamRoleFor", () => {
  test("a question about using Hakken takes the quick path, whatever it names", () => {
    expect(teamRoleFor("How do I connect Google Analytics?")).toBeNull();
    expect(teamRoleFor("Make me a task to fix the 404s")).toBeNull();
    expect(teamRoleFor("Where is billing?")).toBeNull();
    expect(teamRoleFor("Remind me on Friday to check rankings")).toBeNull();
  });

  test("a question with no figures in it, asked from no page, takes the quick path", () => {
    expect(teamRoleFor("Hello")).toBeNull();
    expect(teamRoleFor("Thanks, that helps")).toBeNull();
  });

  test("a question's subject names its specialist, the more particular first", () => {
    expect(teamRoleFor("Why did clicks fall last month?")).toBe("INSIGHTS_SEARCH");
    expect(teamRoleFor("Which keywords went up?")).toBe("INSIGHTS_SEARCH");
    expect(teamRoleFor("Why did conversions drop?")).toBe("INSIGHTS_CONVERSION");
    expect(teamRoleFor("Does ChatGPT name us?")).toBe("INSIGHTS_AI_VISIBILITY");
    expect(teamRoleFor("How many backlinks did we gain?")).toBe("INSIGHTS_LINKS");
    expect(teamRoleFor("What did the site audit find?")).toBe("INSIGHTS_TECHNICAL");
    expect(teamRoleFor("How are we doing against competitors?")).toBe("INSIGHTS_MARKET");
    expect(teamRoleFor("How many rage clicks on the contact page?")).toBe("INSIGHTS_BEHAVIOUR");
    expect(teamRoleFor("How are our Google Business reviews?")).toBe("INSIGHTS_LOCAL");
    // Two pages for one search is cannibalisation, though it names a search.
    expect(teamRoleFor("Are two pages on the same search cannibalising each other?")).toBe("INSIGHTS_CANNIBALISATION");
    expect(teamRoleFor("Can I trust the conversion tracking?")).toBe("INSIGHTS_MEASUREMENT");
    // Google Analytics' figures are the Conversion specialist's, as its eye is.
    expect(teamRoleFor("Which pages get the most visits?")).toBe("INSIGHTS_CONVERSION");
    expect(teamRoleFor("Where do our visitors come from?")).toBe("INSIGHTS_CONVERSION");
  });

  test("a question asked from a page, naming no subject, goes to that page's specialist", () => {
    expect(teamRoleFor("What happened here?", "/app/search-console/abc/overview")).toBe("INSIGHTS_SEARCH");
    expect(teamRoleFor("What happened here?", "/app/analytics/abc/conversions")).toBe("INSIGHTS_CONVERSION");
    expect(teamRoleFor("Why is this so low?", "/app/sites/abc/backlinks")).toBe("INSIGHTS_LINKS");
    expect(teamRoleFor("What should I do?", "/app/insights/topics")).toBe("INSIGHTS_HEAD_OF_STRATEGY");
  });

  test("the question's words beat the page it was asked from", () => {
    expect(teamRoleFor("Why did conversions drop?", "/app/search-console/abc/overview")).toBe("INSIGHTS_CONVERSION");
  });

  test("a question about figures naming no subject goes to the Head of Strategy", () => {
    expect(teamRoleFor("How is the website doing?")).toBe("INSIGHTS_HEAD_OF_STRATEGY");
    expect(teamRoleFor("What should we work on this month?")).toBe("INSIGHTS_HEAD_OF_STRATEGY");
    expect(teamRoleFor("Why is traffic down?")).toBe("INSIGHTS_HEAD_OF_STRATEGY");
  });
});

describe("chatTeamSection", () => {
  test("names the specialist without its Insights label, and carries its brief and the chat's rules", () => {
    const section = chatTeamSection("Insights: Search Specialist", "You read Search Console.");
    expect(section).toContain("as the Search Specialist,");
    expect(section).not.toContain("Insights:");
    expect(section).toContain("You read Search Console.");
    expect(section).toContain(CHAT_TEAM_RULES);
  });

  test("the chat's rules hold the Editor's figure rule, conversions and the scale", () => {
    expect(CHAT_TEAM_RULES).toMatch(/Editor checks every number/);
    expect(CHAT_TEAM_RULES).toMatch(/Never write enquiries/);
    expect(CHAT_TEAM_RULES).toMatch(/out of 10/);
  });
});
