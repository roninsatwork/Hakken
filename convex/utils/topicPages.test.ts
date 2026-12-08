import { describe, expect, test } from "vitest";
import { pageFacts, pageKey, topicPagesToRead } from "./topicPages";

describe("what a page read for a topic keeps", () => {
  const markdown = [
    "# App development in London",
    "We have built 120 apps since 2016, and 98% of them are still live.",
    "Read our [Flutter guide](/flutter-app-development/) or see the [React Native page](https://www.ronins.co.uk/react-native-development/#top).",
    "![Team photo](/images/team.png) [![logo](/logo.png)](/)",
    "Ask [another firm](https://chilliapple.co.uk/) if you like, or [call us](tel:0123).",
    "## How much does an app cost?",
    "Last updated on 6 May 2026.",
    "[Flutter guide](/flutter-app-development)",
  ].join("\n");
  const facts = pageFacts(markdown, "https://ronins.co.uk/app-development-london/", "App development London", ['{"@type":"FAQPage","author":{"name":"Anthony"},"datePublished":"2025-01-02"}']);

  test("its headings, and links in its own words to the same website, once each", () => {
    expect(facts.headings).toEqual([{ level: 1, text: "App development in London" }, { level: 2, text: "How much does an app cost?" }]);
    expect(facts.links).toEqual([
      { to: "https://ronins.co.uk/flutter-app-development/", words: "Flutter guide" },
      { to: "https://www.ronins.co.uk/react-native-development/", words: "React Native page" },
      { to: "https://ronins.co.uk/", words: "" },
    ]);
  });

  test("its figures, author, dates and the year it says it was updated", () => {
    expect(facts.figures).toBe(2);
    expect(facts.author).toBe(true);
    expect(facts.faq).toBe(true);
    expect(facts.dates).toEqual(["2025-01-02"]);
    expect(facts.updated).toEqual(["2026"]);
    expect(facts.title).toBe("App development London");
  });

  test("two ways of writing one address meet", () => {
    expect(pageKey("https://www.ronins.co.uk/apps/?x=1#top")).toBe(pageKey("http://ronins.co.uk/apps"));
  });
});

describe("which pages are read for a topic", () => {
  test("every page of the website's own that ranks for the topic, and each tracked website's best few", () => {
    const rows = [
      { site: 0, keyword: "a", url: "https://ronins.co.uk/a/" },
      { site: 0, keyword: "b", url: "https://ronins.co.uk/b/" },
      { site: 0, keyword: "z", url: "https://ronins.co.uk/z/" },
      { site: 1, keyword: "a", url: "https://kyan.com/x/" },
      { site: 1, keyword: "b", url: "https://kyan.com/x/" },
      { site: 1, keyword: "c", url: "https://kyan.com/y/" },
      { site: 1, keyword: "a", url: null },
    ];
    expect(topicPagesToRead(rows, new Set(["a", "b", "c"]), 1)).toEqual(["https://ronins.co.uk/a/", "https://ronins.co.uk/b/", "https://kyan.com/x/"]);
  });
});
