import { describe, expect, test } from "vitest";
import { structuredDataBlocks } from "../webScrapeActions";
import {
  countWords,
  datesFromStructuredData,
  dayFrom,
  LIBRARY_MAX_BODY_LENGTH,
  LIBRARY_SECTION_LENGTH,
  libraryPageFrom,
  librarySearchTerms,
  isReferenceSection,
  keptArticleLines,
  librarySections,
  libraryUrlKey,
  numberedLines,
  publicationFrom,
  readerArticleText,
  titleWithoutSite,
} from "./libraryPage";

/**
 * What the Library makes of a page Firecrawl read
 * (docs/plans/active/content-library-plan.md, L4, L11): the details its meta
 * tags give, blank where they say nothing, and the sections Ask Hakken reads.
 */
describe("a page's details", () => {
  test("words are counted as words, never Markdown's marks or a link's address", () => {
    expect(countWords("## Best practices\n\n- Let [Google](https://google.com/a-b-c) crawl **the page**.")).toBe(7);
    expect(countWords("")).toBe(0);
  });

  test("the same page however it was pasted is one address", () => {
    expect(libraryUrlKey(" https://Example.com/blog/post/#comments ")).toBe("https://example.com/blog/post");
    expect(libraryUrlKey("https://example.com/")).toBe("https://example.com/");
    expect(libraryUrlKey("https://example.com/search?q=1")).toBe("https://example.com/search?q=1");
  });

  test("a date is a calendar day, or nothing when it is not one", () => {
    expect(dayFrom("2026-09-18T23:30:00+01:00")).toBe("2026-09-18");
    expect(dayFrom("18 September 2026")).toBe("2026-09-18");
    expect(dayFrom("yesterday")).toBeUndefined();
    expect(dayFrom("0001-01-01")).toBeUndefined();
    expect(dayFrom(undefined)).toBeUndefined();
  });

  test("the publication is the website's own name, else its address", () => {
    expect(publicationFrom({ ogSiteName: ["Search Engine Land", "SEL"] }, "https://searchengineland.com/x")).toBe("Search Engine Land");
    expect(publicationFrom({}, "https://www.ahrefs.com/blog/link-building")).toBe("ahrefs.com");
  });

  test("a title loses its website's name, and only that", () => {
    expect(titleWithoutSite("AI features and your website | Google Search Central", "Google Search Central")).toBe("AI features and your website");
    expect(titleWithoutSite("Ranking - a guide - Ahrefs", "ahrefs")).toBe("Ranking - a guide");
    expect(titleWithoutSite("Before | after", "Somewhere else")).toBe("Before | after");
  });

  test("a page's meta tags fill the form, and what they do not say stays blank", () => {
    const page = libraryPageFrom("# Heading\n\nSome words here.", {
      ogTitle: "Organic CTR study - Advanced Web Ranking",
      ogSiteName: "Advanced Web Ranking",
      "article:author": "https://facebook.com/someone",
      "article:published_time": "2026-08-05T09:00:00Z",
      "og:locale": "en_GB",
      description: "How often people click.",
    }, "https://www.advancedwebranking.com/seo/organic-ctr");
    expect(page).toEqual({
      title: "Organic CTR study",
      publication: "Advanced Web Ranking",
      author: undefined,
      publishedOn: "2026-08-05",
      updatedOn: undefined,
      description: "How often people click.",
      language: "en-GB",
      body: "# Heading\n\nSome words here.",
      words: 4,
      cut: false,
    });
  });

  test("a page longer than the Library keeps is cut there, and says so", () => {
    const page = libraryPageFrom("word ".repeat(30_000), {}, "https://example.com/long");
    expect(page.body.length).toBe(LIBRARY_MAX_BODY_LENGTH);
    expect(page.cut).toBe(true);
  });
});

describe("Ask Hakken's sections", () => {
  test("an article is cut at its headings, each section starting with its own", () => {
    expect(librarySections("The title", "Opening words.\n\n## First part\n\nIts words.\n\n### Deeper\n\nMore words.")).toEqual([
      { heading: "The title", text: "The title\nOpening words." },
      { heading: "First part", text: "First part\nIts words." },
      { heading: "Deeper", text: "Deeper\nMore words." },
    ]);
  });

  test("a long part is cut at its paragraphs, no section longer than the limit", () => {
    const paragraph = "sentence ".repeat(200).trim();
    const sections = librarySections("Long", Array.from({ length: 6 }, () => paragraph).join("\n\n"));
    expect(sections.length).toBeGreaterThan(1);
    for (const section of sections) {
      expect(section.text.length).toBeLessThanOrEqual(LIBRARY_SECTION_LENGTH);
      expect(section.text.startsWith("Long\n")).toBe(true);
    }
  });

  // insights-helpful-content-plan.md, IH9: the pages an article points to are not what it says.
  test("reference lists and sections made mostly of links are left out; a paragraph with a link stays", () => {
    const body = [
      "Opening words, with [a study](https://example.com/study) that backs them up and explains why it matters.",
      "## Sources",
      "- [Google's guide](https://developers.google.com/search)",
      "## What else to read",
      "- [Ranking systems](https://example.com/a)",
      "- [Spam policies](https://example.com/b)",
      "- [Core updates](https://example.com/c)",
      "One short line of words.",
      "## What it means",
      "Keep your structured data true to what the page shows.",
    ].join("\n");
    expect(librarySections("The title", body).map((section) => section.heading)).toEqual(["The title", "What it means"]);
    expect(isReferenceSection("Further reading", "Anything at all.")).toBe(true);
    expect(isReferenceSection("Why it matters", "Plain words.\nMore plain words.")).toBe(false);
  });

  test("a question is searched by its distinctive words, at most sixteen", () => {
    expect(librarySearchTerms("What are the best practices for structured data, and why?")).toEqual(["best", "practices", "structured", "data"]);
    expect(librarySearchTerms(Array.from({ length: 30 }, (_, index) => `word${index}`).join(" "))).toHaveLength(16);
    expect(librarySearchTerms("Is it ok?")).toEqual([]);
  });
});

// Dates a page gives only in its structured data (docs/plans/active/insights-helpful-content-plan.md, IH10).
describe("dates from a page's structured data", () => {
  // As Nacho Mascort's page writes it: the article's own node, then every work it cites, each with dates of its own.
  const NACHO = JSON.stringify({
    "@context": "https://schema.org",
    "@graph": [
      { "@type": "Person", "@id": "https://nachomascort.com/#person", name: "Nacho Mascort" },
      {
        "@type": "BlogPosting",
        headline: "Quality at Google",
        datePublished: "2026-10-03T00:00:00.000Z",
        dateModified: "2026-10-04T10:00:00.000Z",
        citation: [
          { "@type": "CreativeWork", name: "Creating helpful, reliable, people-first content", datePublished: "2025-09-11" },
          { "@type": "CreativeWork", name: "Google Search's core updates", datePublished: "2026-10-01" },
        ],
      },
    ],
  });

  test("the article's own dates, never those of a work it cites", () => {
    expect(datesFromStructuredData([NACHO])).toEqual({ publishedOn: "2026-10-03", updatedOn: "2026-10-04" });
  });

  test("an article type before a plain web page; a block that is not JSON is passed over", () => {
    const page = JSON.stringify({ "@type": "WebPage", datePublished: "2020-01-01" });
    const article = JSON.stringify({ "@type": ["NewsArticle"], datePublished: "2026-09-18" });
    expect(datesFromStructuredData(["{ not json", page, article])).toEqual({ publishedOn: "2026-09-18", updatedOn: undefined });
    expect(datesFromStructuredData([page])).toEqual({ publishedOn: "2020-01-01", updatedOn: undefined });
    expect(datesFromStructuredData([])).toEqual({});
  });

  test("the meta tags first, the structured data when they say nothing", () => {
    const url = "https://nachomascort.com/en/blog/google-quality-core-updates";
    expect(libraryPageFrom("Words.", {}, url, [NACHO]).publishedOn).toBe("2026-10-03");
    expect(libraryPageFrom("Words.", { publishedTime: "2026-09-30T08:00:00Z" }, url, [NACHO]).publishedOn).toBe("2026-09-30");
  });

  test("a page's structured-data blocks are picked out of its HTML", () => {
    const html = `<html><head><script type="application/ld+json">${NACHO}</script><script>var x = 1;</script>`
      + `<script type='application/ld+json'> {"@type":"WebPage"} </script></head><body></body></html>`;
    expect(structuredDataBlocks(html)).toEqual([NACHO, '{"@type":"WebPage"}']);
    expect(structuredDataBlocks("<p>No data here.</p>")).toEqual([]);
  });
});

/**
 * Keeping only the article (helpful-content-whole-article-2026-12-06.md):
 * the model is shown the page as numbered lines and names the first and last
 * of the article; anything else keeps the page whole.
 */
describe("only the article", () => {
  const ARTICLE_WORDS = Array.from({ length: 30 }, () => "Cover a topic from every side, and link the pages to each other.").join(" ");
  const PAGE = [
    "- [Blog](https://neilpatel.com/blog/)",
    "",
    "# Topical Authority",
    "",
    ARTICLE_WORDS,
    "",
    "## Related Content You Might Like",
  ].join("\n");

  test("the model sees each line with its number, blank lines left out but counted", () => {
    expect(numberedLines(PAGE).split("\n").map((line) => line.slice(0, 12))).toEqual([
      "1: - [Blog](",
      "3: # Topical",
      "5: Cover a t",
      "7: ## Relate",
    ]);
    expect(numberedLines(`${"x".repeat(500)}`)).toHaveLength("1: ".length + 200);
  });

  test("the lines it names are kept, first to last, and nothing around them", () => {
    expect(keptArticleLines(PAGE, 5, 5)).toBe(ARTICLE_WORDS);
    expect(keptArticleLines(PAGE, 3, 6)).toBe(`# Topical Authority\n\n${ARTICLE_WORDS}`);
  });

  test("lines inside the article it says aren't the article go too: an embedded post, one by one or as a run", () => {
    const withPost = [
      ARTICLE_WORDS,
      "",
      "Twitter Embed",
      "",
      "[Visit this post on X](https://x.com/rustybrick/status/1)",
      "",
      "Follow",
      "",
      ARTICLE_WORDS,
    ].join("\n");
    expect(keptArticleLines(withPost, 1, 9, [[3, 7]])).toBe(`${ARTICLE_WORDS}\n\n${ARTICLE_WORDS}`);
    expect(keptArticleLines(withPost, 1, 9, [3, 5, 7])).toBe(`${ARTICLE_WORDS}\n\n${ARTICLE_WORDS}`);
    // Anything else in "drop" is passed over.
    expect(keptArticleLines(withPost, 1, 9, "3-7")).toContain("Twitter Embed");
    expect(keptArticleLines(withPost, 1, 9, [[7, 3], "x", 2.5])).toContain("Follow");
  });

  test("lines that aren't on the page, or too few words to be the article, keep the page whole", () => {
    for (const [first, last] of [[0, 5], [6, 5], [5, 8], [5.5, 6], ["5", 6], [undefined, 5], [7, 7]] as Array<[unknown, unknown]>) {
      expect(keptArticleLines(PAGE, first, last)).toBeNull();
    }
  });
});

/** What a reader sees of the article (helpful-content-whole-article-2026-12-06.md, W3): its text alone, in Hakken's layout. */
describe("the article as readers see it", () => {
  test("no pictures, linked or not, and a link is its words", () => {
    const body = [
      "![Google Jail](https://images.seroundtable.com/google-jail.jpg)",
      "",
      "[![](https://images.seroundtable.com/author.jpg)](https://www.seroundtable.com/author/barry-schwartz)",
      "",
      "Marie Haynes first posted about this on [X](https://x.com/Marie_Haynes/status/2107574453966148024).",
      "",
      "See [Google's guide (2026)](https://developers.google.com/search/docs/(guide)) and [this \"page\"](https://example.com \"its title\").",
    ].join("\n");
    expect(readerArticleText(body)).toBe([
      "Marie Haynes first posted about this on X.",
      "",
      "See Google's guide (2026) and this \"page\".",
    ].join("\n"));
  });

  test("a heading is never also bold, forced line breaks and lines with nothing to read go", () => {
    const body = [
      "## **Key Takeaways**",
      "",
      "Oct 3, 2025\\",
      "Updated May 7, 2026",
      "",
      "·",
      "",
      "—",
      "",
      "https://neilpatel.com/blog/topical-authority/",
      "",
      "",
      "",
      "- Cover a topic from every side.",
    ].join("\n");
    expect(readerArticleText(body)).toBe("## Key Takeaways\n\nOct 3, 2025\nUpdated May 7, 2026\n\n- Cover a topic from every side.");
  });

  test("an opening heading that only repeats the page's title goes; any other heading stays", () => {
    const body = "## Topical Authority: How to Dominate Google Rankings in 2026\n\nCover a topic from every side.";
    expect(readerArticleText(body, "Topical Authority — How to Dominate Google Rankings in 2026")).toBe("Cover a topic from every side.");
    expect(readerArticleText(body, "Quality at Google")).toBe(body);
    expect(readerArticleText(body)).toBe(body);
  });

  test("an article that was already plain text is left as it was", () => {
    const plain = "## The four pillars of quality\n\nQuality is judged on the whole site.\n\n- One\n- Two";
    expect(readerArticleText(plain)).toBe(plain);
  });
});
