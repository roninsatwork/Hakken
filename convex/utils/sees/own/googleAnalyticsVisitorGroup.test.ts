import { describe, expect, it } from "vitest";
import { visitorGroupEyeData } from "../eyeData/googleAnalyticsVisits";
import { visitorGroupFindings } from "./googleAnalyticsVisitorGroup";

const NAMES = { visits: "Visits", engaged: "Engaged", conversions: "Conversions", landsMost: "Lands most on" };
const ROW = { label: "new", visits: 63, people: 63, engagementRate: 0.556, conversions: 5, conversionRate: 5 / 63, change: 63 / 95 - 1, landsMost: { share: 27 / 65, visits: 27 } };

/** A group of visitors' own page (Seven tables made lean, 17 December 2026): what its eye is handed, and finds in it. */
describe("a group of visitors' own page, for its eye", () => {
  it("hands the four boxes, its visits before worked back from the table's change", () => {
    const data = visitorGroupEyeData(ROW, { list: "New or returning", group: "New", landsMost: "Brand", before: "November" }, NAMES);
    expect(data).toEqual({
      names: { group: "New", list: "New or returning", before: "November", ...NAMES },
      group: { name: "New", visits: 63, visitsBefore: 95, people: 63, engagementRatePercent: 55.6, conversions: 5, conversionsPerHundred: 7.9 },
      landsMost: { name: "Brand", sharePercent: 41.5, visits: 27, of: 65 },
    });
    expect(visitorGroupEyeData(undefined, { list: "", group: "", landsMost: null, before: "" }, NAMES)).toBeUndefined();
    expect(visitorGroupEyeData(null, { list: "", group: "", landsMost: null, before: "" }, NAMES)).toBeNull();
  });

  it("takes the visits before as the row saved them, where it has them", () => {
    const data = visitorGroupEyeData({ ...ROW, visitsBefore: 94 }, { list: "New or returning", group: "New", landsMost: null, before: "November" }, NAMES);
    expect(data?.group.visitsBefore).toBe(94);
  });

  it("says the group's visits moved first, then its engaged visits and where its visits start", () => {
    const fell = visitorGroupFindings(visitorGroupEyeData(ROW, { list: "New or returning", group: "New", landsMost: "Brand", before: "November" }, NAMES) as never);
    expect(fell.map((one) => one.id)).toEqual(["movedDown:group:visits:New", "holdsMost:engaged:visits:Engaged", "holdsMost:landsMost:visits:Brand"]);
    expect(fell[0].params).toMatchObject({ name: "New", now: 63, before: 95, change: 33.7 });
    // 55.6% of 63 visits engaged: 35, out of New's visits.
    expect(fell[1].params).toMatchObject({ value: 35, outOf: 63, of: "New's visits" });
    // The count and whole the share came from, never 41.5% of the list's 63 (the real press of 17 December 2026).
    expect(fell[2].params).toMatchObject({ share: 41.5, value: 27, outOf: 65, of: "New" });
    const shareOnly = visitorGroupFindings(visitorGroupEyeData({ ...ROW, landsMost: { share: 0.415 } }, { list: "New or returning", group: "New", landsMost: "Brand", before: "November" }, NAMES) as never);
    expect(shareOnly[2].params).not.toHaveProperty("value");
  });

  it("says nothing it can't trust or set against anything: no dates before, too few visits", () => {
    const few = { ...ROW, visits: 4, people: 4, change: null, landsMost: null };
    expect(visitorGroupFindings(visitorGroupEyeData(few, { list: "Age", group: "25–34", landsMost: null, before: "November" }, NAMES) as never)).toEqual([]);
    expect(visitorGroupFindings({})).toEqual([]);
  });
});
