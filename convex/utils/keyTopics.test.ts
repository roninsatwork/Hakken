import { describe, expect, test } from "vitest";
import { bothCover, FIND_INSTRUCTION, readFound, readSuggested, sellingPages, SUGGEST_INSTRUCTION, tidyCovers, topicByWords, withMenu } from "./keyTopics";
import type { OwnPage } from "./topicOwnPages";

const page = (path: string, kind?: string, clicks = 0): OwnPage => ({ page: path, clicks, seen: true, ...(kind ? { kind } : {}) });

describe("a website's key topics, read from its own pages", () => {
  test("the instructions name none of the topics a client was found to have", () => {
    for (const word of ["Branding", "Ecommerce", "Shopify", "WordPress", "UX", "Web design", "Mobile apps", "Ronins", "handle"]) {
      expect(`${FIND_INSTRUCTION} ${SUGGEST_INSTRUCTION}`).not.toContain(word);
    }
  });

  test("pages that sell a service come first, and articles are left out", () => {
    const pages = sellingPages([page("/blog/boiler-tips/", "ARTICLE", 900), page("/drains/", "SERVICE", 2), page("/boilers/", "SERVICE", 10)]);
    expect(pages.map((each) => each.page)).toEqual(["/boilers/", "/drains/"]);
  });

  test("the menu adds only the pages not held, however they end", () => {
    expect(withMenu([{ page: "/boilers/" }], ["https://plumbs.example/boilers", "https://plumbs.example/drains/", "not a link"]).map((each) => each.page)).toEqual(["/boilers/", "/drains/"]);
  });

  test("a topic from no page it was shown, one already there and one joined to another are dropped", () => {
    const answer = { topics: [
      { name: "Boilers", covers: "Boiler repairs, new boilers, and servicing.", pages: [1] },
      { name: "Roofing", covers: "New roofs", pages: [9] },
      { name: "drains", covers: "Blocked drains", pages: [2] },
      { name: "Taps", covers: "New taps", pages: [2] },
      { name: "Empty", covers: "", pages: [1] },
    ] };
    expect(readFound(answer, 2, [{ name: "Drains", covers: "", joined: ["Taps"] }])).toEqual([{ name: "Boilers", covers: "Boiler repairs, new boilers and servicing" }]);
    expect(readFound({ topics: "none" }, 2, [])).toBeNull();
    expect(readFound(null, 2, [])).toBeNull();
  });

  test("a suggestion with no page behind it is nothing, and one that didn't read is null", () => {
    expect(readSuggested({ covers: "Blocked drains and new drains.", pages: [1] }, 3)).toBe("Blocked drains and new drains");
    expect(readSuggested({ covers: "A guess", pages: [] }, 3)).toBe("");
    expect(readSuggested({ pages: [1] }, 3)).toBeNull();
  });

  test("what it covers loses its full stop and the comma before the last and", () => {
    expect(tidyCovers("  Repairs,  new boilers, and servicing. ")).toBe("Repairs, new boilers and servicing");
  });

  test("two topics' words become one list, each thing once", () => {
    expect(bothCover("Repairs, new boilers and servicing", "Radiators, pumps and servicing")).toBe("Repairs, new boilers, servicing, radiators and pumps");
    expect(bothCover("", "Radiators")).toBe("Radiators");
    expect(bothCover("Research and development", "Testing")).toBe("Research and development and testing");
  });

  test("without Jev, keywords go to the topic whose words most of them share, or none", () => {
    const topics = [{ name: "Boilers", covers: "Boiler repairs" }, { name: "Drains", covers: "Blocked drains" }];
    expect(topicByWords(["drains cleaned", "blocked drains leeds", "plumber"], topics)).toBe("Drains");
    expect(topicByWords(["cheap flights", "holidays"], topics)).toBeNull();
  });
});
