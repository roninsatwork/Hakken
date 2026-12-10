import { describe, expect, test } from "vitest";
import { checkStand, checkTeamSteps, kindOfPage, mainHeading, stepAge, teamPrompt, thingsIn, type ToWrite } from "./topicTeamAdvice";

describe("what a key topic covers", () => {
  test("is a list, as its owner wrote it, or its name where it says nothing", () => {
    expect(thingsIn("Ecommerce", "Online shops, Shopify and WooCommerce")).toEqual(["Online shops", "Shopify", "WooCommerce"]);
    expect(thingsIn("Branding", "")).toEqual(["Branding"]);
  });
});

test("a trade term counts as one short word, so it's never swapped for one that means something else", () => {
  const text = "Say how community updates and database integration keep your website safe.";
  expect(stepAge(text, ["community updates", "database integration"])).toBeLessThan(stepAge(text));
});

test("a page's main heading is read from its saved words", () => {
  expect(mainHeading("Menu\n\n# AI **consultancy** in London\n")).toBe("AI consultancy in London");
  expect(mainHeading("No heading here.")).toBeNull();
});

describe("Ask Hakken's words", () => {
  const facts = ["theirs.example/shopify-agency is in Google's top 10 for 13 keywords. Your page for the same thing, /shopify/, is there for none of them.", "People search \"shopify agency uk\" 210 times a month."];
  const thing: ToWrite = { id: "behind-1", thing: "/shopify/", ours: "/shopify/", theirs: "theirs.example/shopify-agency", isNew: false, facts, points: [{ lacks: "", todo: "Add a part on the Shopify apps you build.", terms: ["Shopify apps"] }] };
  const good = { id: "behind-1", title: "Add a part on Shopify apps", paragraphs: ["Add a part on Shopify apps to /shopify/.", "People search \"shopify agency uk\" 210 times a month. See theirs.example/shopify-agency."] };
  const faults = (change: object) => checkTeamSteps({ steps: [{ ...good, ...change }] }, [thing])[0]?.faults.join(" ");

  test("pass where every figure, search and page is its own", () => {
    expect(checkTeamSteps({ steps: [good] }, [thing])).toEqual([{ id: "behind-1", step: { title: good.title, paragraphs: good.paragraphs }, faults: [] }]);
  });

  test("go back for a made-up figure, search or page, for leaving your page out or for hard words", () => {
    expect(faults({ paragraphs: ["Add it to /shopify/. It brings 500 sales."] })).toContain("500");
    expect(faults({ paragraphs: ["Say \"best shopify team\" on /shopify/."] })).toContain("best shopify team");
    expect(faults({ paragraphs: ["Add it to /shopify/ and /other-page/."] })).toContain("/other-page/");
    // The slash of "A/B" is no page.
    expect(faults({ paragraphs: ["Say on /shopify/ how you run A/B tests."] })).toBe("");
    expect(faults({ paragraphs: ["If you offer apps, add them to /shopify/."] })).toContain("if you");
    expect(faults({ paragraphs: ["Add a part on apps."] })).toContain("never names your page");
    expect(faults({ paragraphs: ["Comprehensively communicate application development capabilities on /shopify/ demonstrating organisational experience."] })).toContain("reads at age");
    expect(checkTeamSteps({}, [thing])[0]).toMatchObject({ step: null });
  });

  test("where you stand is held to the same facts", () => {
    expect(checkStand({ stand: ["You're behind on Shopify. Theirs is in the top 10 for 13 keywords and yours for none."] }, "Ecommerce", facts).faults).toEqual([]);
    expect(checkStand({ stand: ["You're behind on Shopify by 40 keywords."] }, "Ecommerce", facts).faults.join(" ")).toContain("40");
    expect(checkStand({}, "Ecommerce", facts).step).toBeNull();
  });

  test("the writer is given where you stand and only the specialist's steps", () => {
    const told = JSON.parse(teamPrompt("Ours", "Ecommerce", [thing], ["You're level on WooCommerce."]));
    expect(told.standing).toEqual(["You're level on WooCommerce."]);
    expect(told.things[0].points).toEqual([{ do: "Add a part on the Shopify apps you build." }]);
  });
});

test("a new page is the kind that ranks: a list of examples isn't a page that sells", () => {
  expect(["/insights/17-best-architect-websites-of-2025/", "/blog/how-does-shopify-work", "/mvp-development"].map(kindOfPage)).toEqual(["EXAMPLES", "GUIDE", "SERVICE"]);
});
