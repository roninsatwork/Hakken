/** How far a readout sits from the pointer, and the least room it keeps from the edges of the room it may use. */
const GAP = 14;
const EDGE = 8;

/**
 * The room a readout may use, in the window's own measure: `width` and `height` are its right and bottom edges, as the
 * window's; `left` and `top` where it starts, right of the side menu where one covers the page.
 */
export type ReadoutRoom = { width: number; height: number; left?: number; top?: number };

/**
 * Where a readout's top left corner goes, in the window's own measure, so the whole of it is always on screen (Anthony,
 * 11 December 2026, with a picture of Topics' map, where Software's figures ran past the right edge of the window: "the
 * hover state should not go off the screen"; and 17 December 2026, a Dashboard figure's small bars whose readout went
 * under the side menu: "we also need to ensure hoever stats never go off screeen").
 *
 * Below and to the right of the pointer while it fits inside the area and the room. To the pointer's left when it
 * would pass either right edge, and to the right again when it fits neither side but the room has space. When it fits
 * no side, it slides in from the room's edge. It moves above the pointer when it would pass the room's bottom, and
 * slides up from the bottom when it fits neither way. `below` keeps it under the pointer, never above, so it never
 * covers the names over a chart's top row (`FromToGrid`).
 */
export function placeReadout(
  pointer: { x: number; y: number },
  size: { width: number; height: number },
  areaRight: number,
  room: ReadoutRoom,
  below = false,
): { x: number; y: number } {
  const roomLeft = (room.left ?? 0) + EDGE;
  const roomTop = (room.top ?? 0) + EDGE;
  const right = pointer.x + GAP;
  const left = pointer.x - GAP - size.width;
  const roomRight = room.width - EDGE;
  const x = right + size.width <= Math.min(areaRight, roomRight) ? right
    : left >= roomLeft ? left
    : right + size.width <= roomRight ? right
    : Math.max(roomLeft, roomRight - size.width);
  const under = pointer.y + GAP;
  if (below) return { x, y: under };
  const above = pointer.y - GAP - size.height;
  const roomBottom = room.height - EDGE;
  const y = under + size.height <= roomBottom ? under
    : above >= roomTop ? above
    : Math.max(roomTop, roomBottom - size.height);
  return { x, y };
}

/**
 * The room a readout drawn inside `from` may use: the window, less a scroll bar, and less the side menu over the
 * page's column. The column (`FluidWorkspace`, `data-page-column`) runs under the side menu and is padded by its width,
 * so a readout put in that padding is hidden behind the menu.
 */
export function readoutRoom(from: Element | null): ReadoutRoom {
  const width = document.documentElement.clientWidth || window.innerWidth;
  const height = document.documentElement.clientHeight || window.innerHeight;
  const column = from?.closest("[data-page-column]");
  if (!(column instanceof HTMLElement)) return { width, height };
  const box = column.getBoundingClientRect();
  const menu = Number.parseFloat(getComputedStyle(column).paddingLeft) || 0;
  return { width: Math.min(width, box.left + column.clientWidth), height: Math.min(height, box.bottom), left: Math.max(0, box.left + menu), top: Math.max(0, box.top) };
}

/**
 * Moves a readout drawn inside `area` (absolute, on a `relative` box) to the pointer, all of it in the room the page
 * gives it, by its own size measured before it's painted. `pointer` is in the area's own measure. Set on the panel
 * itself, so following the pointer never draws the area's children again.
 */
export function moveReadout(panel: HTMLElement, area: HTMLElement, pointer: { x: number; y: number }, below = false): void {
  const bounds = area.getBoundingClientRect();
  const size = panel.getBoundingClientRect();
  const at = placeReadout({ x: bounds.left + pointer.x, y: bounds.top + pointer.y }, size, bounds.right, readoutRoom(area), below);
  panel.style.left = `${at.x - bounds.left}px`;
  panel.style.top = `${at.y - bounds.top}px`;
}
