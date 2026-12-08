import { describe, expect, it } from "vitest";
import { openingKey } from "./openingKey";

/**
 * Topics screens are keyed on what they open on, never the whole address (8 December 2026: typing "web des" in Every
 * topic's search kept "web" and lost the cursor, as the search's own address change rebuilt the screen).
 */
describe("a Topics screen's opening key", () => {
  const key = (query: string) => openingKey(new URLSearchParams(query));

  it("stays the same as the table's search, sort and page change", () => {
    const opening = key("show=LEAD");
    expect(key("show=LEAD&q=web")).toBe(opening);
    expect(key("show=LEAD&q=web+des&sort=volume&dir=asc&page=2&rows=50")).toBe(opening);
  });

  it("changes when a link opens the screen differently", () => {
    expect(key("show=LEAD")).not.toBe(key("show=BEHIND"));
    expect(key("place=top")).not.toBe(key(""));
    expect(key("you=missing")).not.toBe(key(""));
    expect(key("reach=deep")).not.toBe(key(""));
    expect(key("host=a.co.uk")).not.toBe(key("host=b.co.uk"));
  });
});
