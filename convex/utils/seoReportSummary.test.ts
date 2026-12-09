import { describe, expect, it } from "vitest";
import type { ReportPoint } from "./seoReportPoints";
import { checkSummary, shownSummary, summaryAge, summaryItems, summaryPrompt } from "./seoReportSummary";

const points: ReportPoint[] = [
  { id: "p1", group: "pages", says: "Your page /web-design-london/ got 29 Google clicks, down from 1,050 in the 30 days before.", next: "Look at your page /web-design-london/ to see why it lost clicks, then work on winning them back.", page: "/web-design-london/" },
  { id: "p2", group: "searches", says: "Google showed you 900 times for \"ai agency\", at about number 9. That brought no clicks.", next: "Work on your page for \"ai agency\", to move it towards Google's top three." },
];
const opening = "From 9 November to 8 December, you had fewer Google clicks than in the 30 days before.";
const items = summaryItems(opening, points);
const good = [
  { from: ["opening"], text: "From 9 November to 8 December, you had fewer Google clicks than in the 30 days before." },
  { from: ["p1"], text: "Your London web design page got 29 Google clicks. That is down from 1,050 in the 30 days before." },
  { from: ["p2"], text: "Google showed you 900 times for \"ai agency\", at about number 9, but it brought no clicks." },
  { from: ["next1", "next2"], text: "Look at your London web design page to see why it lost clicks. Then work on your page for \"ai agency\"." },
];
const faultsOf = (at: number, text: string) => checkSummary({ paragraphs: good.map((one, index) => (index === at ? { ...one, text } : one)) }, items).faults.join(" ");

describe("what the writer is given", () => {
  it("is the opening, the points and their steps, each by an id, and nothing else of the report", () => {
    expect(items.map((item) => item.id)).toEqual(["opening", "p1", "p2", "next1", "next2"]);
    const sent = JSON.parse(summaryPrompt("example.co.uk", items, points)) as { writeUp: Array<{ id: string; thisIsAbout?: string }> };
    expect(Object.keys(sent)).toEqual(["website", "writeUp"]);
    expect(sent.writeUp.at(-1)?.thisIsAbout).toBe(points[1].says);
  });
});

it("takes the steps from the highest of each kind first, then the highest left", () => {
  const ranked = (["pages", "pages", "pages", "audit"] as const).map((group, at): ReportPoint => ({ id: `p${at}`, group, says: `Point ${at}.`, next: `Step ${at}.`, rank: [2, 0, 1, 3][at] }));
  expect(summaryItems(opening, ranked).filter((item) => item.id.startsWith("next")).map((item) => item.says)).toEqual(["Step 1.", "Step 3.", "Step 2."]);
});

describe("holding the summary to its points", () => {
  it("passes one that says only what they say", () => {
    expect(checkSummary({ paragraphs: good }, items).faults).toEqual([]);
    expect(shownSummary(checkSummary({ paragraphs: good }, items), items)).toEqual({ paragraphs: good.map((one) => one.text), stoodIn: [] });
  });

  it("names a number added or left out, a search made up and an address written out", () => {
    expect(faultsOf(1, "Your London web design page got 29 Google clicks, down from 1,050. That is 97% fewer.")).toContain("has 97, which its points don't");
    expect(faultsOf(1, "Your London web design page got 29 Google clicks.")).toContain("leaves out 1050");
    expect(faultsOf(2, "Google showed you 900 times for \"ai firm\", at about number 9.")).toContain("quotes \"ai firm\"");
    expect(faultsOf(1, "Your page /web-design-london/ got 29 Google clicks, down from 1,050.")).toContain("writes a page's address");
  });

  it("lets a paragraph say which 30 days once, or leave an update's year out", () => {
    expect(faultsOf(1, "Your London web design page got 29 Google clicks, down from 1,050.")).toBe("");
    const update = [{ id: "opening", says: "Google ran its November 2026 core update from 10 November to 24 November." }];
    expect(checkSummary({ paragraphs: [{ from: ["opening"], text: "Google ran its November core update from 10 to 24 November." }] }, update).faults).toEqual([]);
  });

  it("holds a figure to its own paragraph's points, so two can't be swapped", () => {
    expect(faultsOf(2, "Google showed you 29 times for \"ai agency\", at about number 9.")).toContain("has 29");
  });

  it("shows the points' own sentences for a paragraph that fails or was never written, in their place", () => {
    const checked = checkSummary({ paragraphs: [good[0], { from: ["p1"], text: "Your page had 5 clicks." }, good[2]] }, items);
    const shown = shownSummary(checked, items);
    expect(shown.stoodIn).toEqual(["p1", "next1", "next2"]);
    expect(shown.paragraphs).toEqual([good[0].text, points[0].says, good[2].text, `${points[0].next} ${points[1].next}`]);
  });

  it("is every point's own sentences when nothing usable came back", () => {
    for (const answer of [null, "words", { paragraphs: [] }, { paragraphs: [{ from: ["p9"], text: "Made up." }] }]) {
      expect(shownSummary(checkSummary(answer, items), items).paragraphs).toEqual([opening, points[0].says, points[1].says, `${points[0].next} ${points[1].next}`]);
    }
  });

  it("uses a point once, however often it is named", () => {
    const checked = checkSummary({ paragraphs: [...good, good[1]] }, items);
    expect(checked.paragraphs).toHaveLength(4);
    expect(checked.faults.join(" ")).toContain("The paragraph from p1 was left out");
  });

  it("keeps a paragraph a little over age 12, and never one over 14", () => {
    const at = (text: string) => checkSummary({ paragraphs: [{ from: ["opening"], text }] }, [{ id: "opening", says: text }]).paragraphs[0];
    expect(at("From 4 November to 3 December, fewer customers visited the website directly from Google.")).toMatchObject({ soft: true });
    expect(at("From 4 November to 3 December, returning visitors decreased considerably.")).toMatchObject({ soft: false });
  });
});

describe("the reading age", () => {
  const pages = ["/hub/kapferer-brand-identity-prism/"];
  it("leaves out the long words the writer can't change, and counts every other", () => {
    expect(summaryAge("Organisational discoverability deteriorated considerably in November.", pages)).toBeGreaterThan(14);
    const named = "Update your Kapferer brand identity prism page.";
    expect(summaryAge(named, pages)!).toBeLessThan(summaryAge(named, [])!);
  });
});
