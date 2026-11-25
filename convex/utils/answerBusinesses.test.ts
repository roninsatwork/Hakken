import { describe, expect, test } from "vitest";
import { MOST_BUSINESSES, nameKey, otherBusinesses } from "./answerBusinesses";

// The other businesses one AI answer named (generative-search-question-plan-2026-11-25.md, Q3), read from its words as
// assistants write them: each business in bold, or as a bold link.

const LISTED = `There are numerous online retailers in the UK where you can buy good quality door handles.

Some popular online stores for door handles in the UK include:

* **Door Handle Store** specialises in door handles and doorknobs.
* **Handles4U** provides a diverse range of door knobs.
* **The Door Handle Company** is a specialist supplier.
* **IronmongeryDirect** offers a wide selection of door handles.
* **Screwfix** also offers a selection of door handles.

**Specialist Door Handle Retailers:**

* **Jim Lawrence** focuses on UK-made door handles.
* **Screwfix** again, said twice.`;

const OURS = ["morehandles.co.uk", "More Handles", "handles4u.co.uk", "doorhandlecompany.co.uk", "The Door Handle Company", "ironmongerydirect.co.uk"];

describe("the other businesses an answer named", () => {
  test("reads each bold name once, in the answer's order, leaving out yours, your rivals' and the headings", () => {
    expect(otherBusinesses(LISTED, [], OURS)).toEqual(["Door Handle Store", "Screwfix", "Jim Lawrence"]);
  });

  test("reads the linked names where an answer links them, and leaves out the bold words around them", () => {
    const text = "**Top picks**\n\n1. **[Carlisle Brass](https://carlislebrass.co.uk)**: well known.\n2. **[More Handles](https://morehandles.co.uk)**: wide range.\n\n**Tip:** measure first.";
    expect(otherBusinesses(text, [], OURS)).toEqual(["Carlisle Brass"]);
  });

  test("adds the business cards shown beside the answer, once each", () => {
    expect(otherBusinesses("**Screwfix** sells handles.", ["Screwfix", "Toolstation", "More Handles"], OURS)).toEqual(["Screwfix", "Toolstation"]);
  });

  test("names nobody when the words are gone and no cards were shown", () => {
    expect(otherBusinesses(null, [], OURS)).toEqual([]);
  });

  test("leaves out a sentence in bold, and keeps at most the limit", () => {
    expect(otherBusinesses("**Always check the finish before you buy one.**", [], OURS)).toEqual([]);
    const many = Array.from({ length: MOST_BUSINESSES + 5 }, (_, at) => `**Shop ${String.fromCharCode(65 + (at % 26))}${at}**`).join("\n");
    expect(otherBusinesses(many, [], OURS)).toHaveLength(MOST_BUSINESSES);
  });

  test("compares a name and an address the same way", () => {
    expect(nameKey("www.handles4u.co.uk")).toBe(nameKey("Handles4U"));
    expect(nameKey("The Door Handle Company")).toBe("doorhandlecompany");
  });
});
