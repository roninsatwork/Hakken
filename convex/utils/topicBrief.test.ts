import { describe, expect, test } from "vitest";
import { readFixture } from "@/src/test/readFixture";
import { briefItems, choosePrompt, questionText, readChoices, toWrite, websiteItems } from "./topicBrief";
import { candidatesFrom, findingsFrom, type FindingsInput, type Question } from "./topicFindings";

/** The short list the specialist is given, from Ronins' saved figures, with Jev's questions answered by hand as in `topicFindings.test.ts`. */
type Saved = { hosts: string[]; pages: string[]; own: FindingsInput["own"]; headings: Record<string, string>; forwards: Record<string, string>; topics: { key: string; name: string; covers: string; keywords: [string, number, string, [number, number, number][]][] }[] };
const saved = readFixture<Saved>("roninsTopicPlaces");
const candidates = candidatesFrom({
  hosts: saved.hosts, own: saved.own, headings: new Map(Object.entries(saved.headings)), forwards: new Map(Object.entries(saved.forwards)),
  topics: saved.topics.map((topic) => ({ ...topic, keywords: topic.keywords.map(([keyword, volume, topicKey, places]) => ({ keyword, volume, topicKey, places: places.map(([site, position, page]) => ({ site, position, page: saved.pages[page] as string })) })) })),
});
const NOT_THE_SAME = /logo-design-agency\|pixel|consulting$|outsourcing$|hire-ai|crm-software|ecommerce-seo|hybrid|flutter|react-js|our-work/;
const COULD_BUY = /how-does-shopify-work|what-is-shopify-plus|law-firm|recruitment|free-apps-make-money|make-money-with-your-app/;
const byHand = ({ asks, key }: Question) => (asks === "SAME_THING" ? !NOT_THE_SAME.test(key) : asks === "COULD_BUY" && COULD_BUY.test(key));
const found = findingsFrom(candidates, new Map(candidates.questions.map((question) => [question.key, byHand(question)])));
const itemsOf = (key: string) => briefItems(found.topics.find((topic) => topic.key === key)!);

describe("the short list", () => {
  test("for Online shops says where you stand like for like, what to leave and the two guides", () => {
    const items = itemsOf("ecommerce");
    expect(items.map((item) => item.id)).toEqual(["standing", "best-search", "leave-1", "behind-1", "behind-2", "room", "missing-1", "missing-2"]);
    expect(items.find((item) => item.id === "behind-1")?.facts[0]).toBe("chilliapple.co.uk/ecommerce-web-development is in Google's top 10 for 106 keywords. Your page for the same thing, /ecommerce-web-development/, is there for none of them.");
    expect(items.find((item) => item.id === "leave-1")?.facts[0]).toContain("You're level, so leave it for now.");
    expect(items.find((item) => item.id === "missing-1")?.facts).toEqual([
      "You have no page like chilliapple.co.uk/blog/how-does-shopify-work, a guide. It's in Google's top 10 for 7 keywords.",
      "People search \"how does shopify work\" 880 times a month. chilliapple.co.uk is number 9 and you don't rank.",
      "It's the only guide among your tracked websites in the top 10 for that search.",
    ]);
  });

  test("for Mobile apps leads with the two pages that compete", () => {
    expect(itemsOf("mobile-apps").find((item) => item.kind === "COMPETING")?.facts[0]).toBe("Your pages /app-developers-london/ and /mobile-app-developers/ both rank for 4 groups of near-identical searches. Google picks one for some and the other for the rest.");
  });

  test("never holds a home page of a tracked website, prices, reviews or hosting", () => {
    const all = found.topics.flatMap(briefItems).flatMap((item) => [item.theirs ?? "", ...item.facts]).join(" ");
    expect(all).not.toMatch(/plugandplaydesign\.co\.uk\/(?:\s|$)|\bprice|\breview|\bhosting/i);
  });

  test("for the main page names the three weakest and where to start", () => {
    const items = websiteItems(found);
    expect(items.map((item) => item.id)).toEqual(["weakest-1", "weakest-2", "weakest-3", "strong"]);
    expect(items[2]?.facts).toContain("Start here: it's the closest to page one.");
    expect(items[3]?.facts[0]).toBe("You're ahead of every tracked website on AI, Branding, Marketing and Web design.");
  });
});

test("Jev reads the pages and searches a question is about", () => {
  const question = candidates.questions.find((each) => each.key.includes("law-firm"))!;
  const text = questionText(candidates, question, "Web design: Web design, web development, WordPress and Webflow", ["/web-design-london/ | Web Design London"]);
  expect(text).toContain("law firm web design");
  expect(text).toContain("The business sells: Web design");
});

describe("what the specialist chooses", () => {
  const items = itemsOf("mobile-apps");
  const pages = ["/app-developers-london/ | App Developers London", "/mobile-app-developers/ | Mobile App Developers"];

  test("is held to the items that can be steps and to the website's own pages", () => {
    const read = readChoices({ steps: [
      { id: "competing-1", do: "Keep the London page for London. Make the other about the whole UK.", link: "/mobile-app-developers" },
      { id: "standing", do: "Celebrate." },
      { id: "missing-1", do: "If you offer apps, write a guide." },
      { id: "behind-1", do: "Add more words.", link: "/made-up/" },
    ], none: "Nothing else is worth doing yet." }, items, pages);
    expect(read.chosen).toEqual([{ id: "competing-1", todo: "Keep the London page for London. Make the other about the whole UK.", link: "/mobile-app-developers/" }]);
    expect(read.left).toHaveLength(3);
    expect(read.none).toBe("Nothing else is worth doing yet.");
  });

  test("goes to the writer with only its own facts", () => {
    const [thing] = toWrite([{ id: "missing-1", todo: "Write a guide to how free apps make money.", link: "/mobile-app-developers/" }], items);
    expect(thing).toMatchObject({ isNew: true, kind: "GUIDE", thing: "how do free apps make money", points: [{ todo: "Write a guide to how free apps make money." }] });
    expect(thing?.facts.at(-1)).toBe("Link it with /mobile-app-developers/.");
  });

  test("is asked with the short list and the business's pages, and never with a whole page", () => {
    const told = JSON.parse(choosePrompt("Ronins", "Mobile apps", "iPhone and Android apps", items, pages));
    expect(Object.keys(told)).toEqual(["business", "keyTopic", "covers", "items", "yourPages"]);
    expect(told.items[0]).not.toHaveProperty("ours");
  });
});
