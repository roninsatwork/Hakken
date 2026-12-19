/**
 * How a map of pages in 3D is turned onto the screen and how it moves (Anthony, 12 November 2026, in the upstream
 * framework: "give it more of a particle feel … we can rotate it around, zoom through it"). The Wiki map's until 19
 * December 2026, when Insights' Harmonic Centrality came to draw a website the same way: `ConstellationMap.tsx` draws both.
 */

export type Point = [number, number, number];

/** The eye: how far round and up it has turned, how far it sits from the point it circles, and that point. */
export type Camera = { yaw: number; pitch: number; distance: number; target: [number, number, number] };

export const DEFAULT_CAMERA: Camera = { yaw: 0.6, pitch: -0.25, distance: 760, target: [0, 0, 0] };
/** Close enough to fly into a page's own cloud and out the other side (Anthony, 2026-11-12: "we need the zoom to go in more"). */
export const MIN_DISTANCE = 24;
export const MAX_DISTANCE = 1800;

/** The most dots the whole map draws, spread over its pages, so a big map turns as smoothly as a small one. */
export const MAP_DOT_BUDGET = 30_000;
/** The fewest dots a page is drawn with, however big the map: still a cloud you can see and point at. */
export const MIN_DOTS_PER_PAGE = 12;

/** A number from 0 to 1 that's always the same for the same page, so a map draws the same way every visit. */
export function hashToUnit(value: string, salt: number): number {
  let hash = 2166136261 ^ salt;
  for (let i = 0; i < value.length; i++) hash = Math.imul(hash ^ value.charCodeAt(i), 16777619);
  return ((hash >>> 0) % 100000) / 100000;
}

/** A page's cloud of dots: each one's offset from the page and its twinkle phase. */
export function cloudOf(id: string, count: number, radius: number): Array<[number, number, number, number]> {
  const dots: Array<[number, number, number, number]> = [];
  for (let d = 0; d < count; d++) {
    const r = radius * (0.35 + 0.65 * hashToUnit(id, 10 + d * 4));
    const theta = hashToUnit(id, 11 + d * 4) * Math.PI * 2;
    const phi = Math.acos(2 * hashToUnit(id, 12 + d * 4) - 1);
    dots.push([
      Math.sin(phi) * Math.cos(theta) * r,
      Math.sin(phi) * Math.sin(theta) * r,
      Math.cos(phi) * r,
      hashToUnit(id, 13 + d * 4) * Math.PI * 2,
    ]);
  }
  return dots;
}

/** Anything nearer the eye than this is behind you, so flying in carries you through. */
const NEAR = 10;

/**
 * The lens grows with the frame, so the map fills a full window as it fills the page, and leans towards the frame's width
 * so a wide frame is used.
 */
const lensOf = (width: number, height: number) => Math.min(Math.min(width, height) * 1.45, Math.max(width, height) * 0.6);

/** A move across the screen, in pixels, as a move in the map's own space for something `depth` away from the eye. */
export function acrossScreen(dx: number, dy: number, camera: Camera, width: number, height: number, depth = camera.distance): Point {
  const lens = lensOf(width, height);
  if (lens <= 0) return [0, 0, 0];
  const right = (dx * depth) / lens;
  const down = (dy * depth) / lens;
  const cy = Math.cos(camera.yaw), sy = Math.sin(camera.yaw), cp = Math.cos(camera.pitch), sp = Math.sin(camera.pitch);
  return [right * cy - down * sp * sy, down * cp, -right * sy - down * sp * cy];
}

/** How far from the middle of the map the eye may look, so it can never be dragged out of sight. */
const REACH = 420;
export function keptInSight([x, y, z]: Point): Point {
  const far = Math.hypot(x, y, z);
  return far <= REACH ? [x, y, z] : [(x / far) * REACH, (y / far) * REACH, (z / far) * REACH];
}

/**
 * Zooms straight in or out on one point of the map: the eye moves along its line to that point, so the point stays where it
 * is on the screen (Anthony, 19 December 2026: "a zoom it goes sideways"). Gives the new distance and where the eye looks.
 */
export function zoomOn(point: Point, target: Point, distance: number, factor: number): { target: Point; distance: number } {
  const next = clampDistance(distance * factor);
  const closer = 1 - next / distance;
  return { distance: next, target: keptInSight([0, 1, 2].map((axis) => target[axis] + (point[axis] - target[axis]) * closer) as Point) };
}

/**
 * Turn a point in the constellation onto the screen: its x and y, how much
 * nearer things are drawn larger, and how far away it is. `null` when the
 * point is behind the eye, which is how flying in carries you through a cloud.
 */
export function projectPoint(
  point: readonly [number, number, number],
  camera: Camera,
  width: number,
  height: number,
): [number, number, number, number] | null {
  const cy = Math.cos(camera.yaw);
  const sy = Math.sin(camera.yaw);
  const cp = Math.cos(camera.pitch);
  const sp = Math.sin(camera.pitch);
  const px = point[0] - camera.target[0];
  const py = point[1] - camera.target[1];
  const pz = point[2] - camera.target[2];
  const x1 = px * cy - pz * sy;
  const z1 = px * sy + pz * cy;
  const y2 = py * cp - z1 * sp;
  const z2 = py * sp + z1 * cp;
  const depth = z2 + camera.distance;
  if (depth < NEAR) return null;
  const scale = lensOf(width, height) / depth;
  return [width / 2 + x1 * scale, height / 2 + y2 * scale, scale, depth];
}

export function clampDistance(distance: number) {
  return Math.min(MAX_DISTANCE, Math.max(MIN_DISTANCE, distance));
}

/**
 * How the map moves when you touch it. Anthony, 2026-11-12: "the wiki graph
 * move is too sensitive and we need to slow it down a little".
 *
 * Each wheel tick used to fly a fixed 11% closer, however small the tick. A
 * trackpad pinch sends dozens of tiny ticks a second, so a light pinch shot a
 * long way. Now a tick moves the map by how far the fingers actually moved,
 * with a cap, so a gentle pinch is a gentle zoom and one mouse-wheel notch is
 * still one clear step.
 */
export const MAP_MOTION = {
  /** How much of each pixel of wheel travel becomes zoom. */
  wheelPerPixel: 0.0018,
  /** The most one tick can count for, in pixels: about one mouse-wheel notch. */
  wheelTickCap: 50,
  /** How far one pixel of dragging turns the map with Shift held, in radians (was 0.006). */
  dragPerPixel: 0.0036,
  /** How much of the way to a page the map flies each frame (was 0.08). */
  glide: 0.06,
  /** The same while you zoom: quick, so it stops when you stop (Anthony, 19 December 2026). */
  zoomGlide: 0.35,
} as const;

/** WheelEvent.deltaMode: 0 is pixels, 1 is lines, 2 is pages. */
const WHEEL_PIXELS_PER_MODE = [1, 16, 800];

/**
 * What one wheel tick multiplies the camera's distance by: under 1 flies
 * closer, over 1 backs away, and the size follows the tick's own size.
 */
export function wheelZoomFactor(deltaY: number, deltaMode = 0) {
  const pixels = deltaY * (WHEEL_PIXELS_PER_MODE[deltaMode] ?? 1);
  const capped = Math.max(-MAP_MOTION.wheelTickCap, Math.min(MAP_MOTION.wheelTickCap, pixels));
  return Math.exp(capped * MAP_MOTION.wheelPerPixel);
}
