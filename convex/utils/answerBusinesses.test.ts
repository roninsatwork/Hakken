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

// ChatGPT's answer to ronins.co.uk's "Can you recommend a venture studio in London…", as saved on 2026-12-04 and
// shortened: markdown escapes its colons and list numbers, and every business carries the same bold label.
const VENTURE_STUDIOS = String.raw`My strongest recommendation would be **Limehouse Ventures** or **Founder + Lightning**, depending on where you start.

## My top 5 London venture studios
**1\. Limehouse Ventures**

(Best for idea-to-MVP)

**Why I'd recommend them\:** Their approach is explicitly collaborative.

Website: Limehouse Ventures

---
**2\. Founder and Lightning**

**Why I'd recommend them\:** They offer product development and venture building.

---
**3\. Founders Factory**

**Why I'd recommend them\:** They combine venture creation and investment.

---
**4\. Incepteo Labs**

**Why I'd recommend them\:** Their approach covers the entire journey.

---
**5\. Stratova Venture Studio**

**Why I'd recommend them\:** They offer strategy and fundraising support under one roof.

Are you looking for a studio that\:

- **A.** Partners with you from scratch.
- **B.** Joins you as a technical co-founder.`;

const RONINS = ["ronins.co.uk", "Ronins"];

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

  test("leaves out the labels an answer repeats under each business, and reads the names in its numbered list", () => {
    const named = ["Limehouse Ventures", "Founder + Lightning", "Founders Factory", "Incepteo Labs", "Stratova Venture Studio"];
    expect(otherBusinesses(VENTURE_STUDIOS, [], RONINS)).toEqual(named);
    // The app's cards name the same five, one as "Founder and Lightning": each is listed once.
    expect(otherBusinesses(VENTURE_STUDIOS, ["Founder and Lightning", "Founders Factory", "Limehouse Ventures", "Incepteo Labs", "Stratova Venture Studio"], RONINS)).toEqual(named);
  });

  test("leaves out a numbered heading over a list, and a numbered step", () => {
    const text = "**1. Builders Merchants:**\n\n- **Travis Perkins**\n\n**2. Door Outlet**\n\n**3. Define your requirements**";
    expect(otherBusinesses(text, [], RONINS)).toEqual(["Travis Perkins", "Door Outlet"]);
  });

  test("leaves out a bold label worded as a sentence, even used once", () => {
    const text = String.raw`**Best for:** idea-to-MVP. **My recommendation\:** start small. **Why use it:** speed. **How it works:** in sprints. **Where to look\:** directories.`;
    expect(otherBusinesses(text, [], RONINS)).toEqual([]);
  });

  test("keeps a business written with a colon after its name", () => {
    const text = [
      "- **Screwfix:** sells handles.",
      "- **Founders Factory:** builds ventures.",
      "- **Make it Clear:** a London agency.",
      "- **hedgehog lab:** a product studio.",
      "- **Vanilla Circus — near Woking:** a design studio.",
      "- **World of Brass:** door furniture.",
    ].join("\n");
    expect(otherBusinesses(text, [], RONINS)).toEqual(["Screwfix", "Founders Factory", "Make it Clear", "hedgehog lab", "Vanilla Circus — near Woking", "World of Brass"]);
  });

  test("cleans markdown's backslashes off a kept name", () => {
    const text = String.raw`- **Bedales School – Hampshire\:** offers drama. - **Founders Factory\**`;
    expect(otherBusinesses(text, [], RONINS)).toEqual(["Bedales School – Hampshire", "Founders Factory"]);
  });

  test("compares a name and an address the same way", () => {
    expect(nameKey("www.handles4u.co.uk")).toBe(nameKey("Handles4U"));
    expect(nameKey("The Door Handle Company")).toBe("doorhandlecompany");
    expect(nameKey("Founder and Lightning")).toBe(nameKey("Founder + Lightning"));
    expect(nameKey("Brandality")).toBe("brandality");
  });
});
