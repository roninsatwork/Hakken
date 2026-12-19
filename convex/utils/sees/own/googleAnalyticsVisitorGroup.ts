import { moved, isNumber, isRow, partWithFacts, round1, type OwnFound, type Row } from "./shared";
import { GROUP_MOVE, nameIn, namesOf } from "./googleAnalyticsShared";

/**
 * A group of visitors' own page (`visits/group/page.tsx`; Seven tables made lean, 17 December 2026): what its four boxes
 * hold, from `visitorGroupEyeData`. The group's visits against the dates before, said first; then the Classification its
 * visits start on most, and how many of its visits were engaged, as its boxes say them (the page audit, 17 December 2026:
 * the eye found two things at most). Nothing is set against other groups or the whole website: the page shows neither,
 * so the rules never call a figure high or low.
 */
export function visitorGroupFindings(data: Row): OwnFound[] {
  const names = namesOf(data);
  const group = isRow(data.group) ? data.group : null;
  if (!group || !isNumber(group.visits)) return [];
  const name = nameIn(names, "group", "This group");
  const found: OwnFound[] = [];
  const visits = group.visits;
  const before = isNumber(group.visitsBefore) ? group.visitsBefore : null;
  // The headline: the group's visits, up or down, however small the move, as the box says it.
  if (before !== null && before > 0 && visits !== before) {
    const change = Math.abs(visits - before) / before;
    found.push(moved("group", name, "visits", visits, before, 1.5 + Math.min(1, change / GROUP_MOVE / 10)));
  }
  // How many of its visits were engaged, out of its visits: the Engaged box.
  if (visits >= ENGAGED_SAID_FROM && isNumber(group.engagementRatePercent)) {
    const engaged = Math.round((visits * group.engagementRatePercent) / 100);
    found.push(partWithFacts("engaged", nameIn(names, "engaged", "Engaged visits"), "visits", engaged, visits, 1.2, { of: `${name}'s visits` }));
  }
  // Where its visits start: the Lands most on box, said whatever its share, as the box says it.
  const lands = isRow(data.landsMost) ? data.landsMost : null;
  if (lands && typeof lands.name === "string" && isNumber(lands.sharePercent) && visits > 0) {
    const share = round1(lands.sharePercent);
    // The count and the whole the share was worked out from (the landing grid), never the share multiplied by the
    // list's visits: that made "26 of the 63 visits" beside 41.5% (the real press of 17 December 2026).
    const counted = isNumber(lands.visits) && isNumber(lands.of) ? { value: lands.visits, of: lands.of } : null;
    found.push({
      id: `holdsMost:landsMost:visits:${lands.name}`, kind: "holdsMost", list: "landsMost", score: 1 + share / 100,
      params: counted ? { name: lands.name, measure: "visits", share, value: counted.value, outOf: counted.of, of: name } : { name: lands.name, measure: "visits", share, of: name },
      facts: [
        ...(counted ? [
          { key: "value", value: counted.value, unit: "count" as const, label: `${lands.name}: visits that started there` },
          { key: "whole", value: counted.of, unit: "count" as const, label: `${name}: visits counted by where they started` },
        ] : []),
        { key: "share", value: share, unit: "percent", label: `${lands.name}'s share of ${name}'s visits` },
      ],
    });
  }
  return found;
}

/** Fewer visits than this make an engaged share too small to trust: ten. */
const ENGAGED_SAID_FROM = 10;
