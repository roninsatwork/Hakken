import { render, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { renderWithProviders } from "@/src/test/renderWithProviders";
import { AlongTick, SiteBarChart, drawnRows, lineShading, wrapAmong } from "./SiteCharts";

vi.mock("convex/react", async () => (await import("@/src/test/screenMocks")).convexReact());

/**
 * A name beside bars along (`AlongTick`): one line centred on its row, or a
 * long name on two (`wrapName`), as Keyword cannibalisation's groups are.
 */
const drawn = (props: Parameters<typeof AlongTick>[0]) => {
  const { container } = render(<svg><AlongTick x={200} y={40} {...props} /></svg>);
  return [...container.querySelectorAll("tspan")].map((line) => ({ text: line.textContent, dy: line.getAttribute("dy") }));
};

/**
 * A line's shading (2026-11-27): one line alone is shaded, and on a position scale, where 1 sits at the top, the
 * shading fills below the line, towards the bottom of Google, never the space above it.
 */
describe("a line's shading", () => {
  const line = { key: "position", name: "door handles", colour: "#f97316" };

  it("shades one line alone, down to the axis on an ordinary scale", () => {
    expect(lineShading([line], false)).toEqual({ filled: line, down: false });
  });

  it("shades below the line on a position scale", () => {
    expect(lineShading([line], true)).toEqual({ filled: line, down: true });
    expect(lineShading([{ ...line, reversed: true }], false)).toEqual({ filled: { ...line, reversed: true }, down: true });
  });

  it("leaves two lines, or a dashed one, bare", () => {
    expect(lineShading([line, { ...line, key: "rival", dashed: true }], true)).toEqual({ filled: null, down: false });
    expect(lineShading([{ ...line, dashed: true }], true)).toEqual({ filled: null, down: false });
  });
});

describe("a name beside bars along", () => {
  it("is one line centred on its row", () => {
    expect(drawn({ payload: { value: "app developers" } })).toEqual([{ text: "app developers", dy: "0.355em" }]);
  });

  it("breaks a long name onto two lines, centred together", () => {
    expect(drawn({ payload: { value: "wordpress development agency" } })).toEqual([
      { text: "wordpress development", dy: "-0.3em" },
      { text: "agency", dy: "1.25em" },
    ]);
  });
});

/**
 * A bar's figure beside its own bar (2026-10-13): the chart library draws no
 * bar for a nought and numbers its labels by the bars it drew, so every
 * figure after a nought was written one row low — an article's "1 from 593
 * visits" beside the next article's bar.
 */
describe("a bar's figure", () => {
  it("knows the rows a series draws: every number but nought", () => {
    expect(drawnRows([{ v: 1 }, { v: 0 }, { v: 3 }, { v: null }, { v: "2" }], "v")).toEqual([0, 2, 4]);
  });

  it("is written beside its own bar when a bar before it is nought", async () => {
    // A browser's layout, which the test browser has none of: the chart's box is 800 wide, a word as wide as its letters.
    vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
    const measured = vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
      const text = this.id === "recharts_measurement_span";
      const width = text ? (this.textContent ?? "").length * 7 : 800;
      const height = text ? 16 : (this as HTMLElement).classList?.contains("recharts-legend-wrapper") ? 26 : parseFloat((this as HTMLElement).style?.height ?? "") || 300;
      return { width, height, top: 0, left: 0, right: width, bottom: height, x: 0, y: 0, toJSON() {} } as DOMRect;
    });
    try {
      const rows = [
        { label: "Kapferer prism", value: 593, words: "1 from 593 visits" },
        { label: "Neurodiversity", value: 0, words: "0 from 105 visits" },
        { label: "Brand Bible", value: 35, words: "3 from 35 visits" },
      ];
      const { container } = renderWithProviders(
        <SiteBarChart horizontal data={rows} series={[{ key: "value", name: "Visits", colour: "#f97316" }]} labels={(_value, _key, row) => String(row.words)} />,
      );
      await waitFor(() => expect([...container.querySelectorAll(".recharts-label-list text")].map((text) => text.textContent)).toEqual(["1 from 593 visits", "3 from 35 visits"]));
    } finally {
      measured.mockRestore();
    }
  });

  // Anthony, 7 December 2026, of kyan.com's empty column on "Who covers these topics": "Write 0".
  it("writes a nought where its bar would stand, with zeros, and none without", async () => {
    vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
    const measured = vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
      const text = this.id === "recharts_measurement_span";
      const width = text ? (this.textContent ?? "").length * 7 : 800;
      const height = text ? 16 : parseFloat((this as HTMLElement).style?.height ?? "") || 300;
      return { width, height, top: 0, left: 0, right: width, bottom: height, x: 0, y: 0, toJSON() {} } as DOMRect;
    });
    try {
      const rows = [{ label: "pixelfield.co.uk", value: 37 }, { label: "kyan.com", value: 0 }, { label: "ronins.co.uk", value: 36 }];
      const chart = (zeros: boolean) => renderWithProviders(
        <SiteBarChart named data={rows} series={[{ key: "value", name: "Keywords", colour: "#3b82f6" }]} labels={(value) => String(value)} zeros={zeros} />,
      ).container;
      const written = chart(true);
      await waitFor(() => expect([...written.querySelectorAll(".recharts-label-list text")].map((text) => text.textContent)).toEqual(["37", "36"]));
      expect([...written.querySelectorAll(".recharts-reference-dot text")].map((text) => text.textContent)).toEqual(["0"]);
      const plain = chart(false);
      await waitFor(() => expect(plain.querySelectorAll(".recharts-label-list text")).toHaveLength(2));
      expect(plain.querySelectorAll(".recharts-reference-dot text")).toHaveLength(0);
    } finally {
      measured.mockRestore();
    }
  });

  // Anthony, 7 December 2026, drawn on the Topics canvas's websites in a group: a 0 where a website has no keyword in a
  // place, and each website's total over its column.
  it("writes each side-by-side bar's figure, 0 included, and a stacked column's total over it", async () => {
    vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
    const measured = vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
      const text = this.id === "recharts_measurement_span";
      // The key under a chart of two series is a line high, not the chart's whole height.
      const key = this.classList.contains("recharts-legend-wrapper");
      const width = text ? (this.textContent ?? "").length * 7 : 800;
      const height = text || key ? 16 : parseFloat((this as HTMLElement).style?.height ?? "") || 300;
      return { width, height, top: 0, left: 0, right: width, bottom: height, x: 0, y: 0, toJSON() {} } as DOMRect;
    });
    try {
      const places = [{ label: "Top three", its: 2, you: 0 }, { label: "Page two", its: 0, you: 3 }];
      const side = renderWithProviders(
        <SiteBarChart named data={places} series={[{ key: "its", name: "lightflows.co.uk", colour: "#3b82f6" }, { key: "you", name: "ronins.co.uk (you)", colour: "#f97316" }]} labels={(value) => String(value)} zeros />,
      ).container;
      await waitFor(() => expect([...side.querySelectorAll(".recharts-label-list text")].map((text) => text.textContent).sort()).toEqual(["0", "0", "2", "3"]));

      const sites = [{ label: "lightflows.co.uk", top: 2, one: 1 }, { label: "kyan.com", top: 0, one: 0 }];
      const stacked = renderWithProviders(
        <SiteBarChart named stacked zeros data={sites} series={[{ key: "top", name: "Top three", colour: "#1d4ed8" }, { key: "one", name: "Rest of page one", colour: "#60a5fa" }]} labels={(value, key) => (key === "whole" ? String(value) : null)} />,
      ).container;
      await waitFor(() => expect([...stacked.querySelectorAll(".recharts-reference-dot text")].map((text) => text.textContent)).toEqual(["3", "0"]));
      expect(stacked.querySelectorAll(".recharts-label-list text")).toHaveLength(0);
    } finally {
      measured.mockRestore();
    }
  });
});

/** Two sizes of one product were cut to the same two lines, so three of a chart's ten bars read the same (18 December 2026). */
describe("names beside bars that start the same", () => {
  const names = ["Acme and Co - Waltz Round Cupboard Knob on Stepped Rose - Antique Brass - 32mm", "Acme and Co - Waltz Round Cupboard Knob on Stepped Rose - Antique Brass - 38mm", "Acme Cup Handle"];

  it("keeps the start on one line and what tells them apart on the next", () => {
    expect(wrapAmong(names[0], names)).toEqual(["Acme and Co - Waltz…", "Antique Brass - 32mm"]);
    expect(wrapAmong(names[1], names)).toEqual(["Acme and Co - Waltz…", "Antique Brass - 38mm"]);
  });

  it("leaves a name like no other as it was", () => {
    expect(wrapAmong(names[2], names)).toEqual(["Acme Cup Handle"]);
    expect(drawn({ payload: { value: names[2] }, names }).map((line) => line.text)).toEqual(["Acme Cup Handle"]);
  });
});
