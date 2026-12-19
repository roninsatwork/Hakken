import { describe, expect, it } from "vitest";
import { CHANNEL_LINE_COLOURS } from "./app/(dashboard)/app/analytics/_components/AnalyticsChart";
import { LINE_COLOURS } from "./app/(dashboard)/app/analytics/_components/ConversionExplorer";
import { KIND_LINE_COLOURS } from "./ui/components/screens/ConversionsByKindChart";

/**
 * A shop has 13 channels, and a chart drawing a line for each had seven colours: Organic Search and Organic Social were both
 * orange, and Direct and Paid Other both purple (18 December 2026).
 */
describe("a chart with a line for each channel", () => {
  it.each([["Channels", CHANNEL_LINE_COLOURS], ["a page's conversions", LINE_COLOURS], ["a conversion's own lines", KIND_LINE_COLOURS]])("has thirteen colours of its own on %s", (_, colours) => {
    expect(colours.length).toBeGreaterThanOrEqual(13);
    expect(new Set(colours.map((colour) => colour.toLowerCase())).size).toBe(colours.length);
  });
});
