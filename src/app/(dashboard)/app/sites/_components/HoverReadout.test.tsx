import { fireEvent, renderWithProviders as render, screen } from "@/src/test/renderWithProviders";
import { afterEach, describe, expect, it, vi } from "vitest";

import { HoverArea, placeReadout, useHoverReadout } from "./HoverReadout";

/**
 * A hover readout is always whole on screen (Anthony, 11 December 2026, with a picture of Topics' map, where Software's
 * figures for every tracked website ran past the right edge of the window: "the hover state should not go off the
 * screen"). Checked at a laptop's 1,330 wide and his own 3,200.
 */
const LAPTOP = { width: 1330, height: 800 };
const WIDE = { width: 3200, height: 1600 };
/** Software's readout on Topics' map: a table of every tracked website. */
const TABLE = { width: 700, height: 420 };
const SMALL = { width: 160, height: 60 };

const inside = (at: { x: number; y: number }, size: { width: number; height: number }, screenSize: { width: number; height: number }) =>
  at.x >= 0 && at.y >= 0 && at.x + size.width <= screenSize.width && at.y + size.height <= screenSize.height;

describe("where a hover readout goes", () => {
  it("never goes under the side menu: a small chart near it opens its readout to the right, past its own box", () => {
    // The Dashboard's figure boxes, 17 December 2026: the first box's small bars start just right of the 240-pixel menu,
    // and their readout turned left, under the menu, where half of it was hidden.
    const room = { width: 1330, height: 800, left: 240 };
    const at = placeReadout({ x: 300, y: 200 }, SMALL, 480, room);
    expect(at.x).toBe(314);
    expect(at.x).toBeGreaterThanOrEqual(room.left);
  });

  it("slides in from the menu's edge, not the window's, when it fits neither side", () => {
    const room = { width: 900, height: 800, left: 240 };
    const at = placeReadout({ x: 600, y: 100 }, { width: 700, height: 60 }, 900, room);
    expect(at.x).toBe(248);
  });

  it("keeps a readout opened below the pointer below it", () => {
    expect(placeReadout({ x: 200, y: 780 }, SMALL, 1330, LAPTOP, true).y).toBe(794);
  });

  it("opens below and to the right of the pointer where there's room", () => {
    expect(placeReadout({ x: 200, y: 100 }, SMALL, LAPTOP.width, LAPTOP)).toEqual({ x: 214, y: 114 });
  });

  it("turns a wide readout to the pointer's left before it passes the window's right edge", () => {
    for (const screenSize of [LAPTOP, WIDE]) {
      const pointer = { x: screenSize.width - 400, y: 200 };
      const at = placeReadout(pointer, TABLE, screenSize.width + 500, screenSize);
      expect(at.x).toBe(pointer.x - 14 - TABLE.width);
      expect(inside(at, TABLE, screenSize)).toBe(true);
    }
  });

  it("still turns left near the area's own right edge, as before", () => {
    const at = placeReadout({ x: 500, y: 100 }, SMALL, 600, WIDE);
    expect(at.x).toBe(500 - 14 - SMALL.width);
  });

  it("opens right of the pointer past the area when the area's left has no room but the window has", () => {
    const at = placeReadout({ x: 100, y: 100 }, TABLE, 300, WIDE);
    expect(at.x).toBe(114);
  });

  it("slides in from the window's edge when it fits neither side", () => {
    const narrow = { width: 900, height: 800 };
    const at = placeReadout({ x: 450, y: 100 }, TABLE, narrow.width, narrow);
    expect(inside(at, TABLE, narrow)).toBe(true);
  });

  it("moves above the pointer before it passes the window's bottom", () => {
    for (const screenSize of [LAPTOP, WIDE]) {
      const pointer = { x: 200, y: screenSize.height - 100 };
      const at = placeReadout(pointer, TABLE, screenSize.width, screenSize);
      expect(at.y).toBe(pointer.y - 14 - TABLE.height);
      expect(inside(at, TABLE, screenSize)).toBe(true);
    }
  });

  it("slides up from the bottom when it fits neither above nor below", () => {
    const short = { width: 1330, height: 500 };
    const at = placeReadout({ x: 200, y: 250 }, TABLE, short.width, short);
    expect(inside(at, TABLE, short)).toBe(true);
  });
});

function Bars() {
  const { hover, bind } = useHoverReadout<"software">();
  return (
    <HoverArea hover={hover} readout={() => <div>Software figures</div>}>
      <div data-testid="bar" {...bind("software")} />
    </HoverArea>
  );
}

const rect = (left: number, top: number, width: number, height: number) =>
  ({ left, top, width, height, right: left + width, bottom: top + height, x: left, y: top, toJSON: () => ({}) }) as DOMRect;

describe("a hover readout on the page", () => {
  afterEach(() => vi.restoreAllMocks());

  it("is placed by its own measured size so it stays inside the window", () => {
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
      if (this.hasAttribute("data-hover-area")) return rect(0, 0, window.innerWidth, 400);
      if (this.dataset.part === "hover-readout") return rect(0, 0, TABLE.width, TABLE.height);
      return rect(0, 0, 0, 0);
    });
    render(<Bars />);

    const pointer = { x: window.innerWidth - 200, y: window.innerHeight - 50 };
    fireEvent.mouseMove(screen.getByTestId("bar"), { clientX: pointer.x, clientY: pointer.y });

    const readout = screen.getByText("Software figures").closest<HTMLElement>("[data-part='hover-readout']");
    expect(readout).not.toBeNull();
    expect(readout!.style.left).toBe(`${pointer.x - 14 - TABLE.width}px`);
    expect(readout!.style.top).toBe(`${pointer.y - 14 - TABLE.height}px`);
  });

  it("goes when the pointer leaves", () => {
    render(<Bars />);
    const bar = screen.getByTestId("bar");
    fireEvent.mouseMove(bar, { clientX: 10, clientY: 10 });
    expect(screen.getByText("Software figures")).toBeInTheDocument();
    fireEvent.mouseLeave(bar);
    expect(screen.queryByText("Software figures")).toBeNull();
  });
});
