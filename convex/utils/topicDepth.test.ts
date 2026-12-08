import { describe, expect, test } from "vitest";
import { ADVICE_RULES, carriesOn, checkDepth, depthPrompt, sameStanding, withoutNotices, type Standing } from "./topicDepth";
import type { TopicMap } from "./topicalAuthority";

const map: TopicMap = {
  main: "/apps/",
  subtopics: [
    { id: "s1", name: "App cost", wants: "what an app costs", keywords: [0, 1], page: { kind: "MAIN", path: "/apps/" }, why: "Main." },
    { id: "s2", name: "Flutter apps", wants: "a Flutter developer", keywords: [2], page: { kind: "NEW", path: "/apps/flutter/" }, why: "New." },
    { id: "s3", name: "Apps in Leeds", wants: "a Leeds developer", keywords: [3], page: { kind: "LEAVE" }, why: "No office there." },
  ],
};
const pages = [
  { id: "w1", host: "ronins.co.uk", url: "https://ronins.co.uk/apps/", headings: ["Apps", "What an app costs"], text: "We build apps." },
  { id: "w2", host: "kyan.com", url: "https://kyan.com/apps/", headings: [], text: "Apps and Flutter." },
];

describe("Depth: the subtopics each main page answers", () => {
  test("the prompt names the subtopics to answer, never one left out", () => {
    const prompt = depthPrompt("App development", map, pages);
    expect(prompt).toContain("s1 App cost: what an app costs");
    expect(prompt).not.toContain("Apps in Leeds");
    expect(prompt).toContain("Headings: none");
  });

  test("each page's subtopics, a left-out or unknown one refused, a missing page said", () => {
    const checked = checkDepth({ pages: [{ page: "w1", covers: ["s1", "s3", "s1"] }, { page: "w9", covers: [] }] }, map, pages);
    expect(checked.value).toEqual(new Map([["w1", ["s1"]]]));
    expect(checked.faults).toEqual([
      'w1 names "s3", which isn\'t one of the subtopics.',
      '"w9" isn\'t one of the pages, or comes twice.',
      "These pages have no answer: w2.",
    ]);
  });

  test("no list is no answer", () => {
    expect(checkDepth({}, map, pages).value).toBeNull();
  });
});

describe("a page's words without its cookie notice (8 December 2026)", () => {
  // How ronins.co.uk/ai-agency/ was read: a CookieYes notice, every cookie listed, before the page's own words.
  const page = [
    "We value your privacy",
    'We use cookies to enhance your browsing experience. By clicking "Accept All", you consent to our use of cookies.',
    "CustomizeReject AllAccept All",
    "Customize Consent Preferences",
    "Necessary cookies are required to enable the basic features of this site.",
    "NecessaryAlways Active",
    "- Cookie",
    "cookieyes-consent",
    "- Duration",
    "1 year",
    "- Description",
    "CookieYes sets this cookie to remember users' consent preferences.",
    "Save My Preferences",
    "# AI agency in London",
    "We build AI tools that save your team hours each week.",
    "Our privacy policy says how we keep your data safe, and we never sell it.",
  ].join("\n\n");

  test("the notice and its scraps go, the page's own words stay", () => {
    expect(withoutNotices(page).split("\n\n")).toEqual([
      "We value your privacy",
      "# AI agency in London",
      "We build AI tools that save your team hours each week.",
      "Our privacy policy says how we keep your data safe, and we never sell it.",
    ]);
  });

  test("a page about cookies keeps its words", () => {
    const article = "# How cookies work\n\nA cookie is a small file a website keeps on your computer. It remembers you between visits.";
    expect(withoutNotices(article)).toBe(article);
  });
});

describe("advice carried on only when nothing moved", () => {
  const before: Standing = { parts: { coverage: [1, 2], keywords: [3, 10], proof: [1, 1], fresh: [0, 1], ai: [0, 2], depth: [1, 2] }, map };

  test("the same parts and the same map carry it on", () => {
    expect(sameStanding(before, { parts: { ...before.parts }, map: { ...map, subtopics: map.subtopics.map((sub) => ({ ...sub, name: sub.name.toUpperCase(), why: "Reworded." })) } })).toBe(true);
  });

  test("a part that moved, Depth judged or not, or a changed map writes it again", () => {
    expect(sameStanding(before, { parts: { ...before.parts, keywords: [4, 10] }, map })).toBe(false);
    const { depth: _depth, ...unjudged } = before.parts;
    expect(sameStanding(before, { parts: unjudged, map })).toBe(false);
    expect(sameStanding(before, { parts: before.parts, map: { ...map, subtopics: map.subtopics.slice(0, 2) } })).toBe(false);
    expect(sameStanding(before, { parts: before.parts, map: { ...map, main: "/apps-2/" } })).toBe(false);
  });

  test("advice written to older rules is written again, even when nothing moved (8 December 2026)", () => {
    expect(carriesOn({ ...before, rules: ADVICE_RULES }, { parts: { ...before.parts }, map })).toBe(true);
    expect(carriesOn(before, { parts: { ...before.parts }, map })).toBe(false);
    expect(carriesOn({ ...before, rules: "2026-12-06" }, { parts: { ...before.parts }, map })).toBe(false);
    expect(carriesOn({ ...before, rules: ADVICE_RULES }, { parts: { ...before.parts, keywords: [4, 10] }, map })).toBe(false);
  });
});
