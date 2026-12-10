import { describe, expect, test } from "vitest";

import { OTHER_GROUP } from "./topicCounts";
import { ownForTopic, ownPageIndex, type OwnPage } from "./topicOwnPages";
import { groupBySections, sectionName } from "./topicSections";

/** A shop's topics in the shop's own sections. */

const SECTIONS: Record<string, string[]> = {
  hinges: ["butt-hinges", "gate-hinges", "piano-hinges"],
  locks: ["rim-locks", "sash-locks", "padlocks"],
  lighting: ["wall-lights", "pendant-lights", "bulbs"],
  "handles-knobs": ["pull-handles", "door-knobs", "cup-handles"],
  hardware: ["screws", "castors", "seals"],
  "buy-by-brand": ["acme-locks", "acme-hinges", "acme-lights"],
};
const category = (page: string): OwnPage => ({ page, kind: "CATEGORY", clicks: 0, seen: true });
const pagesOf = (sections: typeof SECTIONS) => Object.entries(sections).flatMap(([section, names]) => [category(`/${section}.html`), ...names.map((name) => category(`/${section}/${name}.html`))]);
const index = ownPageIndex(pagesOf(SECTIONS));
const topic = (key: string, keyword: string, volume: number, page: string | null = null) => {
  const keywords = [{ keyword, volume }];
  return { key, keywords, own: ownForTopic(index, keywords), page };
};

describe("grouping by a shop's own sections", () => {
  test("each topic joins the section its words or its page point to, the most searched first, and the rest are Other", () => {
    const groups = groupBySections([
      topic("gate", "gate hinges", 900), topic("long", "long hinges", 50), topic("pad", "padlocks", 300), topic("ranks", "brass screws", 10, "/hardware/screws.html"), topic("odd", "garden gnome", 5000),
    ], index);
    expect(groups?.map((group) => [group.name, group.section, group.topics])).toEqual([
      ["Hinges", "hinges", ["gate", "long"]], ["Locks", "locks", ["pad"]], ["Hardware", "hardware", ["ranks"]], [OTHER_GROUP, undefined, ["odd"]],
    ]);
  });

  test("brands are no section, and a website with fewer than five sections is grouped by its topics' words", () => {
    const { hardware: _hardware, ...four } = SECTIONS;
    expect(groupBySections([topic("gate", "gate hinges", 900)], ownPageIndex(pagesOf(four)))).toBeNull();
  });

  test("a section is named from its address", () => {
    expect(["hinges", "front-door-furniture", "cupboard-handles-knobs"].map(sectionName)).toEqual(["Hinges", "Front door furniture", "Cupboard handles and knobs"]);
  });
});
