import { describe, expect, it } from "vitest";
import { acrossScreen, clampDistance, keptInSight, projectPoint, zoomOn, type Camera, type Point } from "./constellationGeometry";

/** How the Wiki map and Insights' map of a website move (Anthony, 19 December 2026: "its super hard to navigate around"). */
const camera: Camera = { yaw: 0.9, pitch: -0.4, distance: 700, target: [20, -30, 10] };
const page: Point = [120, 60, -80];
const [WIDTH, HEIGHT] = [1200, 600];

describe("moving round a map in 3D", () => {
  it("slides a page by exactly as far as the pointer went", () => {
    const [x, y, , depth] = projectPoint(page, camera, WIDTH, HEIGHT)!;
    const across = acrossScreen(-70, -45, camera, WIDTH, HEIGHT, depth);
    const slid = { ...camera, target: camera.target.map((value, axis) => value + across[axis]) as Point };
    const [movedX, movedY] = projectPoint(page, slid, WIDTH, HEIGHT)!;
    expect(movedX - x).toBeCloseTo(70, 5);
    expect(movedY - y).toBeCloseTo(45, 5);
  });

  it("keeps the page under the pointer where it is while it zooms in and out", () => {
    const [x, y] = projectPoint(page, camera, WIDTH, HEIGHT)!;
    for (const factor of [0.5, 0.9, 1.3]) {
      const zoomed = zoomOn(page, camera.target, camera.distance, factor);
      const [nextX, nextY, scale] = projectPoint(page, { ...camera, ...zoomed }, WIDTH, HEIGHT)!;
      expect(nextX).toBeCloseTo(x, 5);
      expect(nextY).toBeCloseTo(y, 5);
      expect(scale > projectPoint(page, camera, WIDTH, HEIGHT)![2]).toBe(factor < 1);
    }
  });

  it("stops at the nearest and the furthest, and can't be dragged out of sight", () => {
    const near = zoomOn(page, camera.target, clampDistance(0), 0.5);
    expect(near).toEqual({ distance: clampDistance(0), target: camera.target });
    expect(Math.hypot(...keptInSight([9_000, 0, 0]))).toBeCloseTo(420);
    expect(keptInSight([10, 20, 30])).toEqual([10, 20, 30]);
  });
});
