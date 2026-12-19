import { describe, expect, it } from "vitest";
import { datesRead, daysSaid } from "./assistantDates";

describe("daysSaid", () => {
  it("writes two days as a person does", () => {
    expect(daysSaid("2026-11-01", "2026-11-30")).toBe("1 to 30 November 2026");
    expect(daysSaid("2026-10-29", "2026-11-28")).toBe("29 October to 28 November 2026");
    expect(daysSaid("2025-12-18", "2026-01-02")).toBe("18 December 2025 to 2 January 2026");
    expect(daysSaid("2026-12-01", "2026-12-01")).toBe("1 December 2026");
  });
});

describe("datesRead", () => {
  it("gives a finished month its own dates, never how far the data runs (19 December 2026)", () => {
    expect(datesRead("lastMonth", "2026-12-18")).toMatchObject({ theseDates: "1 to 30 November 2026", datesBefore: "1 to 31 October 2026", figuresTo: "2026-11-30" });
  });

  it("gives a month still going the days it has, against the same days of the month before", () => {
    expect(datesRead("thisMonth", "2026-12-18")).toMatchObject({ theseDates: "1 to 18 December 2026", datesBefore: "1 to 18 November 2026", figuresTo: "2026-12-18" });
  });

  it("gives no dates where the source holds none of the period yet", () => {
    expect(datesRead("thisMonth", "2026-11-30", "2026-12-01")).toEqual({ figuresTo: "2026-11-30" });
  });
});
