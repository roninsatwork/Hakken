"use client";

import { useCallback, useEffect, useRef, useState, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { Maximize2, Minimize2, Minus, Plus, RotateCcw, X } from "lucide-react";

import { ChartTooltipSurface } from "@/src/ui/components/charts/ChartTooltip";
import { cn } from "@/src/ui/lib/utils";
import { useReducedMotion } from "@/src/hooks/useReducedMotion";
import { LAYER } from "@/src/ui/lib/layers";
import { ControlsBox } from "@/src/ui/components/screens/ControlsBox";
import { Button, buttonClasses } from "@/src/ui/components/screens/Button";
import { TableSearchInput } from "@/src/ui/components/screens/TableControls";
import { MENU_PANEL } from "@/src/ui/components/screens/ControlFace";
import {
  DOTS_GROUND,
  DOTS_LABEL,
  DOTS_LABEL_FOCUS,
  DOTS_LINK,
  DOTS_LINK_DUST,
  DOTS_LINK_DUST_LIT,
  DOTS_LINK_FADED,
  DOTS_LINK_LIT,
  DOTS_STAR,
} from "@/src/ui/components/dots/dotsPalette";
import {
  DEFAULT_CAMERA,
  MAP_MOTION,
  acrossScreen,
  clampDistance,
  hashToUnit,
  keptInSight,
  projectPoint,
  wheelZoomFactor,
  zoomOn,
  type Camera,
  type Point,
} from "./constellationGeometry";

/** The map's own small buttons: square, in a control's line, on solid ground so they read over the dots that slide behind them. */
const MAP_BUTTON = "border border-line-control bg-background";

/** How many names the Wiki map shows at once, and the longest. */
const WIKI_NAMES = { most: 12, letters: 32 };
/** The biggest a page's own dot gets on the Wiki map, in pixels. */
const MARKER_MOST = 11;
/** How long Watch it grow takes to bring every page in. */
const GROW_MS = 7000;
/** How far the pointer may slip, in pixels, before a press is a drag rather than a click. */
const CLICK_SLIP = 4;
/** How near the eye stops when it flies to a page. */
const FLY_TO = 220;
/** How slowly it turns on its own, in radians a frame. */
const TURN_SPEED = 0.0016;

type Rgb = readonly [number, number, number];
const css = ([r, g, b]: Rgb) => `rgb(${r}, ${g}, ${b})`;

/** One page, or one group of pages, on a map. */
export type MapNode = {
  id: string;
  title: string;
  colour: Rgb;
  /** Where it sits, and its cloud's dots: each one's offset from it and its twinkle phase. */
  p: Point;
  dots: ReadonlyArray<readonly [number, number, number, number]>;
  size: number;
  /** Its place in Watch it grow, from 0. */
  rank: number;
  /** Named however far away it is, and drawn as a ring: a page nothing links to. */
  always?: boolean;
  hollow?: boolean;
};

/** What a map says, in the words of the screen it's on. */
export type MapWords = {
  summary: string; find: string; clear: string; grow: string; growing: string; growLine: (shown: number) => string; turnStop: string; turnStart: string;
  zoomIn: string; zoomOut: string; zoomReset: string; fillWindow: string; fillLeave: string; scrollNudge: string; hint: string;
  cardLabel: string; noMatch: string; close: string; open: string; joinedHeading: string; onlyJoined: string; showEverything: string; list: string;
};

type Pointing = { index: number; id: string; x: number; y: number } | null;

/**
 * Pages in 3D, to turn round, fly through, search, watch grow and fill the window with (Anthony, 12 November 2026, in the
 * upstream framework: "perhaps this can animate, we can rotate it around, zoom through it"). The Wiki map and Insights'
 * Harmonic Centrality are both drawn by it ("i want tthe same contols as teh wiki too", 18 December 2026), so a change to
 * one is a change to the other. The screen hands in its pages, where each sits, its colours and its words.
 *
 * Every page is a small cloud of shimmering dots round one solid marker, and every line has a mote of dust running along
 * it. It opens still. Drag to slide it, hold Shift and drag to turn it, or press Turn slowly. Click on it and scroll, pinch,
 * or press + and −, to zoom straight in and out on what's under the pointer. Clicking a page opens a small card, and a
 * double-click flies to it. Until 19 December 2026 a drag turned it and a zoom pulled the nearest page to the middle
 * (Anthony: "a zoom it goes sideways and rotates ... its super hard to navigate around", then "Change both maps"). Anyone who has asked for less motion gets a still map that
 * only moves when they move it.
 *
 * `lines` is what they mean. "joins" are the pages' links, so pointing at a page lights its own. "ways" are the way to each
 * page from home, so a page's links are lit, as `joinedTo` gives them, once it's picked.
 *
 * The canvas is a picture; every page is also a link in a list a screen reader or keyboard can reach.
 */
export function ConstellationMap({ nodes, edges, joinedTo, lines, words: t, kindOf, figures, readout, hrefOf, joinedNote, cardLine, legend, filters, hidden, names = WIKI_NAMES, markerMost = MARKER_MOST, tabled = false, opening, onPick }: {
  nodes: readonly MapNode[];
  /** Pairs of places in `nodes`, each with a phase for the dust that runs along it. */
  edges: ReadonlyArray<readonly [number, number, number]>;
  /** The places of the pages joined to one, as its card lists them. */
  joinedTo: (index: number) => readonly number[];
  lines: "joins" | "ways";
  words: MapWords;
  /** What sort of page it is, in words: never by colour alone. */
  kindOf: (index: number) => string;
  /** The hover's lines under the page's name, or else `readout`, its figures a line each in the app's chart readout. */
  figures?: (index: number) => ReactNode;
  readout?: (index: number) => ReactNode;
  hrefOf: (index: number) => string;
  /** Said in the card in place of its list of pages, while they load or when they couldn't be read. */
  joinedNote?: string | null;
  cardLine: (index: number) => ReactNode;
  legend?: ReactNode;
  /** The map's own filters, or null for none: its search, they and its two buttons then sit in the app's box of controls. */
  filters?: ReactNode;
  /** Pages left off the map for now, by a filter. */
  hidden?: (index: number) => boolean;
  /** How many names show at once without pointing, and how long each may be. */
  names?: { most: number; letters: number };
  /** How big a page's own dot may get, in pixels: bigger for groups of pages. */
  markerMost?: number;
  /** The same pages are a table under the map, so its hidden list of links isn't a stop for the Tab key as well. */
  tabled?: boolean;
  /** The page the map opens on, with its card. */
  opening?: string | null;
  onPick?: (id: string | null) => void;
}) {
  const reducedMotion = useReducedMotion();
  const joins = lines === "joins";
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const cameraRef = useRef<Camera>({ ...DEFAULT_CAMERA, target: [...DEFAULT_CAMERA.target] });
  /** Where the eye is heading: the page you flew towards, or the middle. */
  const aimRef = useRef<[number, number, number]>([...DEFAULT_CAMERA.target]);
  const targetDistanceRef = useRef(DEFAULT_CAMERA.distance);
  /** A drag under way: where the pointer was last, how far it has gone, and how far away what it took hold of is. */
  const dragRef = useRef<{ x: number; y: number; gone: number; depth: number; turn: boolean } | null>(null);
  const overRef = useRef(false);
  /** The map was clicked and the pointer hasn't left it since, so a plain scroll zooms. */
  const heldRef = useRef(false);
  /** How quickly the eye goes to where it's heading: slowly when it flies to a page, at once when you zoom. */
  const glideRef = useRef<number>(MAP_MOTION.glide);
  /** Each page's marker as last drawn: its index, centre, size and how far away it is. */
  const screenRef = useRef<Array<[number, number, number, number, number]>>([]);
  const growStartRef = useRef<number | null>(null);
  /** Watch it grow was pressed: the next frame starts it. */
  const growAskedRef = useRef(false);

  const [pointingAt, setPointing] = useState<Pointing>(null);
  // The chosen page is held by its id, never its place in the list. The list
  // reorders whenever the wiki learns or the AI uses a page, and a place
  // then named a different page, so the card could open the wrong one and
  // the drawing could stop on a place that was gone (2026-11-12).
  const [selectedId, setSelectedId] = useState<string | null>(opening ?? null);
  const [onlyNeighbours, setOnlyNeighbours] = useState(false);
  const [query, setQuery] = useState("");
  // It opens still and turns only when asked (Anthony, 19 December 2026: "its super hard to navigate around").
  const [turning, setTurning] = useState(false);
  const [growShown, setGrowShown] = useState<number | null>(null);
  const [nudge, setNudge] = useState(false);
  // Fill the window (Anthony, 2026-11-12: "almost like a full screen
  // option"): the map covers the whole browser window, over the menus, until
  // the same button or Esc brings it back.
  const [filling, setFilling] = useState(false);
  useEffect(() => {
    if (!filling) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setFilling(false);
      setPointing(null);
    };
    window.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
    };
  }, [filling]);

  // Opened on a page, it flies there once, from the whole map.
  const opened = useRef(false);
  useEffect(() => {
    const start = opening && !opened.current ? nodes.find((node) => node.id === opening) : undefined;
    if (!start) return;
    opened.current = true;
    aimRef.current = [...start.p];
    targetDistanceRef.current = clampDistance(FLY_TO);
  }, [opening, nodes]);

  const selectedIndex = selectedId === null ? -1 : nodes.findIndex((node) => node.id === selectedId);
  // A picked page a filter has hidden is put down until it's back, so its card never speaks of a page that isn't there.
  const selected = selectedIndex >= 0 && !hidden?.(selectedIndex) ? selectedIndex : null;
  const setSelected = (index: number | null) => {
    const id = index === null ? null : (nodes[index]?.id ?? null);
    setSelectedId(id);
    onPick?.(id);
  };
  const pointing = pointingAt && nodes[pointingAt.index]?.id === pointingAt.id ? pointingAt : null;

  // The drawing loop reads the latest of these without starting again.
  const live = useRef({ filling, pointing, selected, onlyNeighbours, query, turning, growShown, joinedTo, hidden });
  useEffect(() => {
    live.current = { filling, pointing, selected, onlyNeighbours, query, turning, growShown, joinedTo, hidden };
  }, [filling, pointing, selected, onlyNeighbours, query, turning, growShown, joinedTo, hidden]);

  /**
   * The page whose marker is under a point on the map. Only the markers are
   * pages; the soft dots round them are decoration and never answer the
   * pointer, so flying close to one page can't swallow every click (Anthony,
   * 2026-11-12: "I cannot click on anything else other than this … can we
   * distinguish the clickable one against the decoration"). `slack` widens
   * the search, for flying in towards the nearest page.
   */
  const pickAt = useCallback((x: number, y: number, slack = 0) => {
    let best: { index: number; x: number; y: number } | null = null;
    let bestDistance = Infinity;
    for (const [index, sx, sy, marker] of screenRef.current) {
      const distance = Math.hypot(sx - x, sy - y);
      if (distance < Math.max(marker + 12, 22, slack) && distance < bestDistance) {
        bestDistance = distance;
        best = { index, x: sx, y: sy };
      }
    }
    return best;
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    // Hakken's live setting (src/hooks/useReducedMotion.ts): turning it on or off redraws the map at once.
    const lessMotion = reducedMotion;
    const font = getComputedStyle(canvas).fontFamily;
    const start = performance.now();
    let frame = 0;
    let lastShown = -1;
    let nudgeTimer: ReturnType<typeof setTimeout> | undefined;

    // Scrolling down the page never moves the map (Anthony, 2026-11-12: "only make the map move with a key press and a
    // scroll"), until you click on it: then a plain scroll zooms, with no key to hold, until the pointer leaves it (19
    // December 2026). Ctrl or ⌘ with the wheel zooms either way, and so does a trackpad pinch, which the browser sends as a
    // wheel with Ctrl held. Filling the window there's no page to scroll, so it always zooms.
    const onWheel = (event: WheelEvent) => {
      if (!event.ctrlKey && !event.metaKey && !heldRef.current && !live.current.filling) {
        setNudge(true);
        clearTimeout(nudgeTimer);
        nudgeTimer = setTimeout(() => setNudge(false), 1600);
        return;
      }
      event.preventDefault();
      const bounds = canvas.getBoundingClientRect();
      const x = event.clientX - bounds.left;
      const y = event.clientY - bounds.top;
      // What's under the pointer stays under it: the page there, or else that spot level with the middle of the view.
      const hit = pickAt(x, y);
      const camera = cameraRef.current;
      const across = acrossScreen(x - bounds.width / 2, y - bounds.height / 2, camera, bounds.width, bounds.height);
      const spot = hit ? nodes[hit.index].p : (camera.target.map((value, axis) => value + across[axis]) as Point);
      const zoomed = zoomOn(spot, aimRef.current, targetDistanceRef.current, wheelZoomFactor(event.deltaY, event.deltaMode));
      targetDistanceRef.current = zoomed.distance;
      aimRef.current = zoomed.target;
      glideRef.current = MAP_MOTION.zoomGlide;
      setNudge(false);
      setTurning(false);
    };
    canvas.addEventListener("wheel", onWheel, { passive: false });

    const draw = (now: number) => {
      const state = live.current;
      const dpr = window.devicePixelRatio || 1;
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
        canvas.width = Math.round(width * dpr);
        canvas.height = Math.round(height * dpr);
      }
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = DOTS_GROUND;
      ctx.fillRect(0, 0, width, height);

      const camera = cameraRef.current;
      const seconds = (now - start) / 1000;
      // It holds still while the pointer is over it, so a page never drifts
      // out from under the pointer you are aiming with (Anthony, 2026-11-12:
      // "it's really hard to select an item").
      if (state.turning && !dragRef.current && !overRef.current && !lessMotion) camera.yaw += TURN_SPEED;
      const glide = lessMotion ? 1 : glideRef.current;
      camera.distance += (targetDistanceRef.current - camera.distance) * glide;
      for (let axis = 0; axis < 3; axis++) camera.target[axis] += (aimRef.current[axis] - camera.target[axis]) * glide;

      // Watch it grow: pages come in one by one, in the order they were learned.
      let visible = nodes.length;
      if (growAskedRef.current) {
        growAskedRef.current = false;
        growStartRef.current = now;
      }
      if (growStartRef.current !== null) {
        const progress = Math.min(1, (now - growStartRef.current) / GROW_MS);
        visible = Math.max(1, Math.ceil(progress * nodes.length));
        // Its last frame is told even when the last page came in a frame or two before, or it would say it's growing for good.
        if (visible !== lastShown || progress >= 1) {
          lastShown = visible;
          setGrowShown(progress >= 1 ? null : visible);
        }
        if (progress >= 1) growStartRef.current = null;
      }

      // Pointing lights a page's links only where the lines are its links: where they're the way from home, picking does.
      const focus = state.selected ?? (joins ? state.pointing?.index : undefined) ?? null;
      const joined = focus !== null ? state.joinedTo(focus) : [];
      const lit = focus !== null ? new Set([focus, ...joined]) : null;
      const search = state.query.trim().toLowerCase();
      const only = state.onlyNeighbours && state.selected !== null ? lit : null;
      const shown = (i: number) => nodes[i].rank < visible && !state.hidden?.(i) && (only ? only.has(i) : true);

      // A slow drift of loose stars behind everything, as on the home page.
      ctx.fillStyle = DOTS_STAR;
      for (let i = 0; i < 140; i++) {
        const sx = ((i * 97.3 + (lessMotion ? 0 : seconds * ((i % 5) + 1) * 0.6)) % (width + 20)) - 10;
        const sy = (i * 53.7) % height;
        ctx.globalAlpha = lessMotion ? 0.3 : 0.15 + 0.25 * Math.abs(Math.sin(seconds * 0.7 + i));
        ctx.fillRect(sx, sy, 1.2, 1.2);
      }
      ctx.globalAlpha = 1;

      const joinedHere = new Set(joined);
      const projected = nodes.map((node) => projectPoint(node.p, camera, width, height));

      const picked = joins || focus === null ? [] : joined.map((from) => [from, focus, hashToUnit(nodes[from].id, 9)] as const);
      for (const [a, b, phase] of [...edges, ...picked]) {
        if (!shown(a) || !shown(b)) continue;
        const from = projected[a];
        const to = projected[b];
        if (!from || !to) continue;
        const isLit = lit !== null && ((b === focus && joinedHere.has(a)) || (joins && a === focus && joinedHere.has(b)));
        ctx.strokeStyle = isLit ? DOTS_LINK_LIT : lit ? DOTS_LINK_FADED : DOTS_LINK;
        ctx.lineWidth = isLit ? 1.2 : 0.8;
        ctx.beginPath();
        ctx.moveTo(from[0], from[1]);
        ctx.lineTo(to[0], to[1]);
        ctx.stroke();
        if (!lessMotion) {
          const along = (seconds * 0.25 + phase) % 1;
          ctx.fillStyle = isLit ? DOTS_LINK_DUST_LIT : DOTS_LINK_DUST;
          ctx.fillRect(from[0] + (to[0] - from[0]) * along - 1, from[1] + (to[1] - from[1]) * along - 1, 2, 2);
        }
      }

      const order = nodes
        .map((_, i) => i)
        .filter(shown)
        .sort((x, y) => (projected[y]?.[3] ?? 0) - (projected[x]?.[3] ?? 0));
      // First the decoration: each page's soft cloud, far to near. It sits
      // behind every marker and is never clicked.
      for (const i of order) {
        const node = nodes[i];
        if (!projected[i]) continue;
        const faded = (lit !== null && !lit.has(i)) || (search !== "" && !node.title.toLowerCase().includes(search));
        const bloom = growStartRef.current !== null && node.rank === visible - 1 ? 1.8 : 1;
        const size = node.size * bloom;
        ctx.fillStyle = css(node.colour);
        for (const [dx, dy, dz, twinkle] of node.dots) {
          const wobble = lessMotion ? 0 : Math.sin(seconds * 1.3 + twinkle) * 1.4;
          const dot = projectPoint([node.p[0] + dx * size + wobble, node.p[1] + dy * size, node.p[2] + dz * size], camera, width, height);
          if (!dot) continue;
          // Nearer dots are drawn bigger, as a real zoom should (Anthony,
          // 2026-11-12: "the dots never get bigger the closer I get"). Far
          // away they are tiny square sparks, as on the home page; close up
          // they are soft round discs that fade the bigger they get, so they
          // read as the background you are flying through, never as pages.
          const r = Math.min(90, Math.max(1.5, 3 * dot[2]));
          const shimmer = lessMotion ? 0.8 : 0.55 + 0.45 * Math.sin(seconds * 2 + twinkle * 3);
          const soft = r < 3 ? 1 : r < 10 ? 0.7 : 0.4;
          ctx.globalAlpha = (faded ? 0.12 : 1) * shimmer * soft * Math.min(1, dot[2] * 1.9);
          if (r < 3) {
            ctx.fillRect(dot[0] - r / 2, dot[1] - r / 2, r, r);
          } else {
            ctx.beginPath();
            ctx.arc(dot[0], dot[1], r / 2, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
      ctx.globalAlpha = 1;

      // Then the pages themselves: one solid dot in the kind's colour with a
      // white ring, drawn over all the decoration, so what you can click is
      // never in doubt. Names go under the nearest markers without pointing,
      // as many as fit without overlapping, and always under the page you
      // point at, the page you picked and the pages joined to it.
      const screen: Array<[number, number, number, number, number]> = [];
      const placed: Array<[number, number, number, number]> = [];
      const labels: Array<{ index: number; must: boolean; x: number; y: number }> = [];
      const labelBudget = new Set(
        order
          .filter((i) => onMap(projected[i], width, height))
          .sort((x, y) => (projected[y]?.[2] ?? 0) - (projected[x]?.[2] ?? 0))
          .slice(0, names.most),
      );
      ctx.textAlign = "center";
      for (const i of order) {
        const node = nodes[i];
        const centre = projected[i];
        if (!centre || centre[0] < -40 || centre[0] > width + 40 || centre[1] < -40 || centre[1] > height + 40) continue;
        const faded = (lit !== null && !lit.has(i)) || (search !== "" && !node.title.toLowerCase().includes(search));
        const marker = Math.min(markerMost, Math.max(4.5, (3 + 2.2 * centre[2]) * node.size));
        const ringed = i === state.pointing?.index || i === state.selected;
        ctx.globalAlpha = faded ? 0.35 : 1;
        if (ringed) {
          ctx.strokeStyle = DOTS_LINK_LIT;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.arc(centre[0], centre[1], marker + 7, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.fillStyle = css(node.colour);
        ctx.beginPath();
        ctx.arc(centre[0], centre[1], marker, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = DOTS_LABEL_FOCUS;
        ctx.lineWidth = ringed ? 2.5 : 1.5;
        ctx.stroke();
        if (node.hollow) {
          ctx.fillStyle = DOTS_GROUND;
          ctx.beginPath();
          ctx.arc(centre[0], centre[1], Math.max(1, marker - 3), 0, Math.PI * 2);
          ctx.fill();
        }
        screen.push([i, centre[0], centre[1], marker, centre[3]]);

        const must = node.always === true || (lit !== null && lit.has(i) && (joins || i === focus)) || (search !== "" && node.title.toLowerCase().includes(search));
        if (i === state.pointing?.index || faded || (!must && !labelBudget.has(i))) continue;
        labels.push({ index: i, must, x: centre[0], y: centre[1] + marker + 16 });
      }
      // The names that must show go down first, nearest first, and the rest are left out where they'd run into one.
      for (const label of [...labels.filter((one) => one.must).reverse(), ...labels.filter((one) => !one.must).reverse()]) {
        const title = nodes[label.index].title;
        const text = title.length > names.letters ? `${title.slice(0, names.letters - 1)}…` : title;
        ctx.font = `${label.index === focus ? 600 : 400} 13px ${font}`;
        const half = ctx.measureText(text).width / 2 + 4;
        const box: [number, number, number, number] = [label.x - half, label.y - 12, label.x + half, label.y + 4];
        const clash = placed.some((o) => box[0] < o[2] && box[2] > o[0] && box[1] < o[3] && box[3] > o[1]);
        if (clash && label.index !== focus && !(label.must && joins)) continue;
        placed.push(box);
        ctx.globalAlpha = 1;
        ctx.fillStyle = label.index === focus ? DOTS_LABEL_FOCUS : DOTS_LABEL;
        ctx.fillText(text, label.x, label.y);
      }
      ctx.globalAlpha = 1;
      screenRef.current = screen;
    };

    // The map rests while nobody can see it: scrolled out of view, or the tab in the background
    // (wiki-sonae-catch-up-plan-2026-11-21.md, S3). It picks up where it was when it comes back.
    let onScreen = true;
    const wanted = () => onScreen && document.visibilityState !== "hidden";
    const loop = (now: number) => {
      draw(now);
      frame = wanted() ? requestAnimationFrame(loop) : 0;
    };
    const wake = () => {
      if (frame === 0 && wanted()) frame = requestAnimationFrame(loop);
    };
    const watcher = typeof IntersectionObserver === "function"
      ? new IntersectionObserver((entries) => {
        onScreen = entries.some((entry) => entry.isIntersecting);
        wake();
      })
      : null;
    watcher?.observe(canvas);
    document.addEventListener("visibilitychange", wake);
    frame = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(frame);
      watcher?.disconnect();
      document.removeEventListener("visibilitychange", wake);
      clearTimeout(nudgeTimer);
      canvas.removeEventListener("wheel", onWheel);
    };
  }, [nodes, edges, joins, names.most, names.letters, markerMost, pickAt, filling, reducedMotion]);

  const local = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const bounds = event.currentTarget.getBoundingClientRect();
    return { x: event.clientX - bounds.left, y: event.clientY - bounds.top };
  };

  const onPointerDown = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    heldRef.current = true;
    const { x, y } = local(event);
    const hit = pickAt(x, y);
    const held = hit ? screenRef.current.find(([index]) => index === hit.index) : undefined;
    dragRef.current = { x: event.clientX, y: event.clientY, gone: 0, depth: held?.[4] ?? cameraRef.current.distance, turn: event.shiftKey };
    event.currentTarget.setPointerCapture?.(event.pointerId);
  };
  const onPointerMove = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current;
    if (drag) {
      const dx = event.clientX - drag.x;
      const dy = event.clientY - drag.y;
      drag.x = event.clientX;
      drag.y = event.clientY;
      drag.gone += Math.hypot(dx, dy);
      // A shaky click is still a click.
      if (drag.gone <= CLICK_SLIP) return;
      const camera = cameraRef.current;
      if (drag.turn || event.shiftKey) {
        camera.yaw += dx * MAP_MOTION.dragPerPixel;
        camera.pitch = Math.max(-1.3, Math.min(1.3, camera.pitch + dy * MAP_MOTION.dragPerPixel));
      } else {
        // It slides with the pointer, so the page you took hold of stays under it, and any zoom or flight stops there.
        const across = acrossScreen(-dx, -dy, camera, event.currentTarget.clientWidth, event.currentTarget.clientHeight, drag.depth);
        camera.target = keptInSight(camera.target.map((value, axis) => value + across[axis]) as Point);
        aimRef.current = [...camera.target];
        targetDistanceRef.current = camera.distance;
      }
      return;
    }
    const { x, y } = local(event);
    const hit = pickAt(x, y);
    // The name label stays inside the map's frame, however near the edge the page is.
    const width = event.currentTarget.clientWidth;
    const room = readout ? 180 : 116;
    if (hit?.index !== pointing?.index) {
      setPointing(hit ? { ...hit, id: nodes[hit.index].id, x: Math.max(room, Math.min(hit.x, width - room)) } : null);
    }
  };
  const onPointerUp = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current;
    dragRef.current = null;
    if (drag && drag.gone <= CLICK_SLIP) {
      const { x, y } = local(event);
      setSelected(pickAt(x, y)?.index ?? null);
      setOnlyNeighbours(false);
    } else if (drag) {
      setTurning(false);
    }
  };

  const flyBy = (factor: number) => {
    // Straight in or out on the middle of the view.
    targetDistanceRef.current = clampDistance(targetDistanceRef.current * factor);
    glideRef.current = MAP_MOTION.zoomGlide;
    setTurning(false);
  };
  const onDoubleClick = (event: ReactMouseEvent<HTMLCanvasElement>) => {
    const bounds = event.currentTarget.getBoundingClientRect();
    const hit = pickAt(event.clientX - bounds.left, event.clientY - bounds.top);
    if (hit) goTo(hit.index);
  };
  const reset = () => {
    targetDistanceRef.current = DEFAULT_CAMERA.distance;
    cameraRef.current.yaw = DEFAULT_CAMERA.yaw;
    cameraRef.current.pitch = DEFAULT_CAMERA.pitch;
    aimRef.current = [...DEFAULT_CAMERA.target];
    glideRef.current = MAP_MOTION.glide;
    setTurning(false);
    setSelected(null);
    setOnlyNeighbours(false);
    setQuery("");
  };
  /** Fly to a page and open its card. */
  const goTo = (index: number) => {
    aimRef.current = [...nodes[index].p];
    glideRef.current = MAP_MOTION.glide;
    targetDistanceRef.current = clampDistance(FLY_TO);
    setTurning(false);
    setOnlyNeighbours(false);
    setSelected(index);
  };
  const find = (value: string) => {
    setQuery(value);
    const needle = value.trim().toLowerCase();
    const hit = needle ? nodes.findIndex((node, index) => !hidden?.(index) && node.title.toLowerCase().includes(needle)) : -1;
    if (hit >= 0) goTo(hit);
  };
  const grow = () => {
    growAskedRef.current = true;
    setSelected(null);
    setGrowShown(1);
  };

  const card = selected !== null ? nodes[selected] : null;
  const joinedCard = selected !== null ? joinedTo(selected).filter((index) => !hidden?.(index)) : [];
  const needle = query.trim().toLowerCase();
  const nothingFound = needle !== "" && !nodes.some((node, index) => !hidden?.(index) && node.title.toLowerCase().includes(needle));
  const hovered = pointing ? nodes[pointing.index] : null;

  const actions = selected === null ? null : (
    <div className="flex flex-wrap gap-2">
      <Link href={hrefOf(selected)} className={buttonClasses("primary")}>
        {t.open}
      </Link>
      {joins || joinedCard.length > 0 ? (
        <Button variant="outline" onClick={() => setOnlyNeighbours((current) => !current)}>
          {onlyNeighbours ? t.showEverything : t.onlyJoined}
        </Button>
      ) : null}
    </div>
  );

  // The map's frame. Filling the window lifts it to the top of the page, so
  // nothing the app draws (the main menu, the top bar) can sit over it.
  const frame = (
    <div
      data-filling={filling || undefined}
      className={cn(
        "overflow-hidden",
        filling ? cn("fixed inset-0", LAYER.OVERLAY) : "relative h-[440px] border border-line lg:h-[600px]",
      )}
      style={{ backgroundColor: DOTS_GROUND }}
      // Off the map, its buttons and its card, a scroll moves the page again.
      onPointerLeave={() => {
        heldRef.current = false;
      }}
    >
      <canvas
        ref={canvasRef}
        role="img"
        aria-label={t.summary}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onDoubleClick={onDoubleClick}
        onPointerEnter={() => {
          overRef.current = true;
        }}
        onPointerLeave={() => {
          overRef.current = false;
          dragRef.current = null;
          setPointing(null);
        }}
        className={cn("block h-full w-full touch-none font-sans", hovered ? "cursor-pointer" : "cursor-grab active:cursor-grabbing")}
      />

      <div className={cn("absolute right-3 top-3 flex gap-1", LAYER.RAISED)}>
        <Button variant="icon" aria-label={t.zoomIn} title={t.zoomIn} onClick={() => flyBy(0.78)} className={MAP_BUTTON}>
          <Plus className="h-4 w-4" />
        </Button>
        <Button variant="icon" aria-label={t.zoomOut} title={t.zoomOut} onClick={() => flyBy(1.28)} className={MAP_BUTTON}>
          <Minus className="h-4 w-4" />
        </Button>
        <Button variant="icon" aria-label={t.zoomReset} title={t.zoomReset} onClick={reset} className={MAP_BUTTON}>
          <RotateCcw className="h-4 w-4" />
        </Button>
        <Button
          variant="icon"
          aria-label={filling ? t.fillLeave : t.fillWindow}
          title={filling ? t.fillLeave : t.fillWindow}
          aria-pressed={filling}
          onClick={() => { setFilling((current) => !current); setPointing(null); }}
          className={MAP_BUTTON}
        >
          {filling ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
        </Button>
      </div>

      {hovered && pointing ? (
        <div
          role="status"
          className={cn("pointer-events-none absolute", readout ? "w-max" : cn("max-w-[220px] px-2.5 py-1.5 text-center", MENU_PANEL), LAYER.RAISED)}
          style={{
            left: pointing.x,
            top: pointing.y,
            transform: pointing.y < (readout ? 190 : 72) ? "translate(-50%, 18px)" : "translate(-50%, calc(-100% - 14px))",
          }}
        >
          {readout ? <ChartTooltipSurface wide heading={hovered.title}>{readout(pointing.index)}</ChartTooltipSurface> : (
            <>
              <span className="block break-words text-[13px] font-semibold text-foreground">{hovered.title}</span>
              <span className="block text-[13px] text-secondary">{figures?.(pointing.index)}</span>
            </>
          )}
        </div>
      ) : null}

      {card && selected !== null ? (
        <aside
          aria-label={t.cardLabel}
          className={cn("absolute right-3 top-14 flex max-h-[calc(100%-68px)] w-[min(300px,calc(100%-24px))] flex-col gap-2.5 overflow-y-auto p-4", MENU_PANEL, LAYER.RAISED)}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <span className="flex items-center gap-1.5 text-[13px] text-secondary">
                {/* Round on purpose: the dot the map draws for this kind of page, the chart's own mark. */}
                <span aria-hidden="true" className="h-2 w-2 rounded-full" style={{ backgroundColor: css(card.colour) }} />
                {kindOf(selected)}
              </span>
              <h3 className="mt-1 break-words text-[16px] font-semibold text-foreground">{card.title}</h3>
            </div>
            <Button variant="icon" aria-label={t.close} onClick={() => setSelected(null)} className="shrink-0">
              <X className="h-4 w-4" />
            </Button>
          </div>
          <p className="text-[13px] leading-relaxed text-secondary">
            {cardLine(selected)}
          </p>
          {/* A page can have fifty that link to it, so what you can do sits over the list rather than below it. */}
          {joins ? null : actions}
          {joinedNote ? <p className="text-[13px] text-muted">{joinedNote}</p> : null}
          {joinedCard.length > 0 ? (
            <div className="flex flex-col gap-1">
              <span className="text-[13px] font-medium text-muted">{t.joinedHeading}</span>
              <ul className="flex flex-col">
                {joinedCard.map((index) => (
                  <li key={nodes[index].id}>
                    <Button
                      variant="ghost"
                      onClick={() => goTo(index)}
                      className="flex w-full items-center gap-2 px-1.5 py-1 text-left text-[13px] text-foreground"
                    >
                      {/* Round on purpose: the map's own dot for the page. */}
                      <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: css(nodes[index].colour) }} />
                      <span className="min-w-0 flex-1 break-words">{nodes[index].title}</span>
                      <span className="shrink-0 text-[13px] text-muted">{kindOf(index)}</span>
                    </Button>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {joins ? actions : null}
        </aside>
      ) : null}

      {nudge ? (
        <p role="status" className={cn("pointer-events-none absolute left-1/2 top-1/2 max-w-[calc(100%-24px)] -translate-x-1/2 -translate-y-1/2 bg-background/85 px-3 py-2 text-center text-[13px] text-foreground", LAYER.RAISED)}>
          {t.scrollNudge}
        </p>
      ) : null}

      {nothingFound ? (
        <p role="status" className={cn("absolute bottom-3 left-3 bg-background px-2.5 py-1.5 text-[13px] text-foreground", LAYER.RAISED)}>{t.noMatch}</p>
      ) : growShown !== null ? (
        <p className={cn("absolute bottom-3 left-3 bg-background/80 px-2.5 py-1.5 text-[13px] tabular-nums text-secondary", LAYER.RAISED)}>
          {t.growLine(growShown)}
        </p>
      ) : null}
    </div>
  );

  // Watch it grow and the turning are all motion, so neither is offered to anyone who has asked for less.
  const search = <TableSearchInput value={query} onChange={find} placeholder={t.find} clearLabel={t.clear} />;
  const motion = reducedMotion ? null : (
    <>
      <Button variant="outline" onClick={grow} disabled={growShown !== null}>{growShown !== null ? t.growing : t.grow}</Button>
      <Button variant="outline" onClick={() => setTurning((current) => !current)} aria-pressed={turning}>{turning ? t.turnStop : t.turnStart}</Button>
    </>
  );

  return (
    <div className="flex min-w-0 flex-col gap-4">
      {filters !== undefined ? <ControlsBox search={<div className="pl-3 pr-2">{search}</div>}>{filters}{motion}</ControlsBox> : (
        <div className="flex flex-wrap items-center gap-2">
          <div className="min-w-0 flex-[1_1_260px]">{search}</div>
          {motion}
        </div>
      )}

      {legend}

      {filling ? createPortal(frame, document.body) : frame}

      <p className="text-[13px] leading-relaxed text-secondary">{t.hint}</p>

      {/* Every page as a link, for a keyboard or a screen reader. */}
      <ul className="sr-only" aria-label={t.list}>
        {nodes.map((node, index) => (
          <li key={node.id}>
            <Link href={hrefOf(index)} tabIndex={tabled ? -1 : undefined}>{`${node.title}, ${kindOf(index)}`}</Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Whether a page is in the frame: one flown past or off the side is never given one of the few names. */
function onMap(at: [number, number, number, number] | null, width: number, height: number): boolean {
  return at !== null && at[0] >= 0 && at[0] <= width && at[1] >= 0 && at[1] <= height;
}
