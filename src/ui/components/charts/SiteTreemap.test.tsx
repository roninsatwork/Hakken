import { cloneElement, type ReactElement } from "react";
import { render } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";
import { SiteTreemap, type SiteTreemapItem } from "./SiteTreemap";

// The test page has no widths: the map is given one, so its boxes are laid out as on a screen.
vi.mock("recharts", async (actual) => ({
  ...(await actual<typeof import("recharts")>()),
  ResponsiveContainer: ({ children }: { children: ReactElement<{ width: number; height: number }> }) => cloneElement(children, { width: 600, height: 320 }),
}));

const item = (name: string, value: number): SiteTreemapItem => ({ id: name, name, value, shade: 1, caption: String(value), readout: [] });

describe("the boxes with no room for their name", () => {
  test("are told to whoever lists them, so each group is named once: in its box or under the map (18 December 2026)", () => {
    const onUnnamed = vi.fn();
    const items = [item("Products", 60_000), item("Categories", 30_000), item("Guides", 5_000), item("Blog", 300), item("Offers", 80)];
    const { container } = render(<SiteTreemap items={items} onUnnamed={onUnnamed} />);
    const inBoxes = [...container.querySelectorAll("text")].map((one) => one.textContent ?? "");
    const under = onUnnamed.mock.lastCall![0] as string[];
    expect(under.length).toBeGreaterThan(0);
    for (const { name } of items) expect([name, inBoxes.includes(name) !== under.includes(name)]).toEqual([name, true]);
  });
});
