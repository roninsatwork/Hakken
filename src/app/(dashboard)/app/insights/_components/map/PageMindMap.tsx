"use client";

import { useState } from "react";
import Link from "next/link";
import { Check, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Info, TriangleAlert } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/src/ui/components/screens/Button";
import { ChartReadoutTable } from "@/src/ui/components/charts/ChartReadoutTable";
import { CHART_COMPARATOR_GREY } from "@/src/ui/components/charts/chartPalette";
import { useElementWidth } from "@/src/hooks/useElementWidth";
import { HoverArea, useHoverReadout } from "../../../sites/_components/HoverReadout";
import { SiteMark } from "../../../sites/_components/SiteMark";
import { formatMonth } from "../../../sites/_components/siteFormat";
import { curve, toggled } from "./mindLayout";

/**
 * A mind map of pages (Topical Maps; Anthony, 10 December 2026: "this needs the an interactive and expandable mindmap with
 * detail pages"), as deep as the map is (11 December 2026, on the website's map: "this map can get verty deep with uyopu open
 * loads and i wamnd all lvel viewable on tis top map", then "these shopuld be clockable to see all 3 levels as acfrodains").
 * Something in the middle, then each branch, the branches under it and their pages, every level opening and closing where it
 * stands, so the map grows as deep as it's opened. Each branch's side is worked out once from how much it holds, so opening
 * one never moves another. A page shows a tick when you have it, an i when it needs work and a warning sign when it's to
 * write, so the shape says it as well as the colour (Anthony is red/green colour blind). Every name opens its own page, and
 * pointing at one shows its figures. Drawn in real pixels at the measured width, so it never stretches.
 */

export type MapKind = "SELLS" | "GUIDE" | "CASE_STUDY";
export type MapStatus = "HAVE" | "IMPROVE" | "WRITE";

/** A box on the map: a key topic or a group (with its counts), or a page on a map. */
export type MapNode = {
  key: string;
  name: string;
  href: string;
  /** A page's status, or null for a key topic or a group. */
  status: MapStatus | null;
  kind?: MapKind;
  /** Searches a month, or null where none is held yet. */
  searches: number | null;
  /** A page's month in the plan, "2027-01", or null with nothing to do. */
  month?: string | null;
  /** A key topic's or a group's pages, and how many the website has. */
  pages?: number;
  haveCount?: number;
  /** A key topic, as its readout says. */
  topic?: boolean;
  /** The side it sits on, left (0) or right (1): set for a key topic's groups, worked out for the website's key topics. */
  side?: 0 | 1;
  /**
   * A search a page is for, under its page (11 December 2026: "i want a full and complete topiocal map in thje mindmap"):
   * the page's name, for its hover.
   */
  search?: { page: string };
  children: MapNode[];
};

const CENTRE_W = 140;
const GAP = 14;
const LEAF_H = 26;
/** A search's row, under its page, and how far in from its page it starts. */
const SEARCH_H = 24;
const INDENT = 22;
/**
 * The room a page's row is kept, so its name can be read: at 1,330 wide, three levels left a page 95 pixels and its name
 * three letters ("We…", 11 December 2026). The boxes before it give up room first, down to `BOX_LEAST`.
 */
const LEAF_LEAST = 200;
const LEAF_MOST = 300;
const BOX_LEAST = 104;
/** A page's row shows its searches beside its name from this wide. Narrower, the name keeps the room and the hover has them. */
const FIGURE_ROOM = 230;

/**
 * Each level's box width on one side, for a map `levels` deep: as wide as its names would like, shrunk evenly where the side
 * shows pages (`leafDepth`, the deepest page row it shows) and a page's row needs the room. A side showing no pages keeps
 * its boxes whole.
 */
export function boxWidthsFor(levels: number, sideWidth: number, leafDepth: number | null): number[] {
  const wanted = levels >= 3 ? [0, 136, 150] : [0, 190, 190];
  if (leafDepth === null) return wanted;
  const columns = Math.max(1, leafDepth - 1);
  const asked = Array.from({ length: columns }, (_, at) => wanted[at + 1] ?? 150).reduce((sum, w) => sum + w, 0);
  const room = sideWidth - LEAF_LEAST - GAP * columns;
  const scale = room < asked ? Math.max(0, room) / asked : 1;
  return wanted.map((w) => (w ? Math.max(BOX_LEAST, Math.floor(w * scale)) : 0));
}
/** The room between boxes at each depth. */
const GAPS_Y = [14, 14, 8, 2, 2];
const fmt = (value: number) => value.toLocaleString("en-GB");

/** A page or a search, drawn as a row: a key topic and a group are boxes. A page's searches stack under it, in its column. */
const isRow = (node: MapNode) => node.pages === undefined;
const ownHeight = (node: MapNode, depth: number) => (isRow(node) ? (node.search ? SEARCH_H : LEAF_H) : depth === 1 ? 52 : 44);
type Laid = { node: MapNode; depth: number; top: number; height: number; middle: number; open: boolean; parent: Laid | null; side: 0 | 1 };

function measure(node: MapNode, depth: number, open: ReadonlySet<string>): number {
  const own = ownHeight(node, depth);
  if (!open.has(node.key) || node.children.length === 0) return own;
  if (isRow(node)) return own + node.children.length * SEARCH_H + 4;
  const gap = GAPS_Y[depth + 1] ?? 2;
  const under = node.children.reduce((sum, child) => sum + measure(child, depth + 1, open), 0) + gap * (node.children.length - 1);
  return Math.max(own, under);
}

function place(node: MapNode, depth: number, open: ReadonlySet<string>, top: number, side: 0 | 1, parent: Laid | null, out: Laid[]) {
  const height = measure(node, depth, open);
  const isOpen = open.has(node.key) && node.children.length > 0;
  // A page with its searches open sits at the top of its block, its searches under it; a box sits in the middle of its own.
  const middle = isRow(node) ? top + ownHeight(node, depth) / 2 : top + height / 2;
  const laid: Laid = { node, depth, top, height, middle, open: isOpen, parent, side };
  out.push(laid);
  if (!isOpen) return;
  if (isRow(node)) {
    node.children.forEach((child, at) => place(child, depth + 1, open, top + ownHeight(node, depth) + at * SEARCH_H, side, laid, out));
    return;
  }
  const gap = GAPS_Y[depth + 1] ?? 2;
  const heights = node.children.map((child) => measure(child, depth + 1, open));
  let y = top + (height - (heights.reduce((sum, h) => sum + h, 0) + gap * (heights.length - 1))) / 2;
  node.children.forEach((child, at) => { place(child, depth + 1, open, y, side, laid, out); y += heights[at] + gap; });
}

/** Which side each branch sits on, worked out once from how many pages it holds, so opening one never moves another. */
export function sidesOf(branches: readonly MapNode[]): (0 | 1)[] {
  const held: [number, number] = [0, 0];
  return branches.map((node) => {
    const side: 0 | 1 = node.side ?? (held[0] <= held[1] ? 0 : 1);
    held[side] += node.pages ?? node.children.length + 1;
    return side;
  });
}

/** Every box on the map where it sits: each side filled from the top. */
export function layTree(branches: readonly MapNode[], open: ReadonlySet<string>): { laid: Laid[]; height: number } {
  const used: [number, number] = [0, 0];
  const laid: Laid[] = [];
  const sides = sidesOf(branches);
  branches.forEach((node, at) => {
    const side = sides[at];
    place(node, 1, open, used[side], side, null, laid);
    used[side] += measure(node, 1, open) + GAPS_Y[1];
  });
  return { laid, height: Math.max(used[0], used[1]) };
}

/** How many columns deep the map goes: a page's searches sit in its own column, so they add none. */
const depthOf = (nodes: readonly MapNode[]): number => {
  const columns = nodes.filter((node) => !node.search);
  return columns.length ? 1 + Math.max(...columns.map((node) => depthOf(node.children))) : 0;
};

/** Every box and page that opens, by key: what "Open every level" opens. */
export function openersOf(nodes: readonly MapNode[]): string[] {
  return nodes.flatMap((node) => (node.children.length ? [node.key, ...openersOf(node.children)] : []));
}

/** A page's status as a shape in its colour: a tick, an i or a warning sign. */
export function StatusMark({ status }: { status: MapStatus | null }) {
  const t = useTranslations("insights.topicalMaps.status");
  if (status === null) return null;
  if (status === "HAVE") return <Check aria-label={t("have")} className="h-3.5 w-3.5 shrink-0 text-success" />;
  if (status === "IMPROVE") return <Info aria-label={t("improve")} className="h-3.5 w-3.5 shrink-0 text-info" />;
  return <TriangleAlert aria-label={t("write")} className="h-3.5 w-3.5 shrink-0 text-warning" />;
}

const STATUS_WORD = { HAVE: "have", IMPROVE: "improve", WRITE: "write" } as const;

function NodeReadout({ node }: { node: MapNode }) {
  const t = useTranslations("insights.topicalMaps");
  if (node.search) {
    return (
      <ChartReadoutTable
        heading={node.name}
        note={t("map.searchNote", { page: node.search.page })}
        columns={[{ key: "searches", label: t("map.searchesAMonth") }]}
        rows={[{ key: node.key, name: node.name, cells: { searches: node.searches === null ? { text: t("noneYet"), quiet: true } : { text: fmt(node.searches) } } }]}
      />
    );
  }
  if (node.pages !== undefined) {
    const pages = node.pages;
    const have = node.haveCount ?? 0;
    return (
      <ChartReadoutTable
        heading={node.name}
        note={node.topic ? t("map.topicNote") : t("map.groupNote")}
        columns={[{ key: "pages", label: t("columns.pages") }, { key: "have", label: t("columns.have") }, { key: "write", label: t("columns.write") }, { key: "searches", label: t("columns.searches") }]}
        rows={[{ key: node.key, name: node.name, cells: { pages: { text: fmt(pages) }, have: { text: fmt(have) }, write: { text: fmt(pages - have) }, searches: { text: fmt(node.searches ?? 0) } } }]}
      />
    );
  }
  return (
    <ChartReadoutTable
      heading={node.name}
      note={`${t(`kinds.${node.kind ?? "SELLS"}`)}. ${node.status ? t(`status.${STATUS_WORD[node.status]}`) : ""}.`}
      columns={[{ key: "searches", label: t("map.searchesAMonth") }, { key: "month", label: t("map.inPlan") }]}
      rows={[{
        key: node.key,
        name: node.name,
        cells: {
          searches: node.searches === null ? { text: t("noneYet"), quiet: true } : { text: fmt(node.searches) },
          month: node.month ? { text: formatMonth(node.month) } : { text: node.status === "HAVE" ? t("map.nothingToDo") : t("plan.notPlanned"), quiet: true },
        },
      }]}
    />
  );
}

export function PageMindMap({ centre, branches, opening, heads }: {
  centre: { name: string; href: string; host?: string; status?: MapStatus | null };
  branches: readonly MapNode[];
  /** The boxes open to start, by key. */
  opening: readonly string[];
  /** Words over each side: "Pages that sell" and "Guides and case studies" on a key topic's map. */
  heads?: [string, string];
}) {
  const t = useTranslations("insights.topicalMaps");
  const [watch, width] = useElementWidth();
  const [open, setOpen] = useState<ReadonlySet<string>>(() => new Set(opening));
  const openers = openersOf(branches);
  const allOpen = openers.length > 0 && openers.every((key) => open.has(key));
  const { hover, bind } = useHoverReadout<string>();
  const { laid, height: treeHeight } = layTree(branches, open);
  const nodes = new Map(laid.map((entry) => [entry.node.key, entry.node]));
  const top = heads ? 36 : 0;
  const height = Math.max(treeHeight, 240) + top;
  const middle = width / 2;
  const levels = depthOf(branches);
  const sideWidth = width / 2 - CENTRE_W / 2 - GAP;
  // Each level but the last is a column of boxes wide enough for its names; the last level's rows take what's left. Each side
  // is sized for what it shows, so a side with nothing open keeps its key topics' names whole.
  const leafDepths: [number | null, number | null] = [null, null];
  for (const entry of laid) if (isRow(entry.node) && !entry.node.search) leafDepths[entry.side] = Math.max(leafDepths[entry.side] ?? 0, entry.depth);
  const boxWidths = [boxWidthsFor(levels, sideWidth, leafDepths[0]), boxWidthsFor(levels, sideWidth, leafDepths[1])];
  const boxOf = (depth: number, side: 0 | 1) => boxWidths[side][depth] ?? boxWidths[side].at(-1) ?? BOX_LEAST;
  const columnStart = (depth: number, side: 0 | 1) => Array.from({ length: depth - 1 }, (_, at) => boxOf(at + 1, side) + GAP).reduce((sum, w) => sum + w, 0);
  // What's left of its side, so a page's row never runs past the map's edge.
  const leafWidth = (depth: number, side: 0 | 1) => Math.max(120, Math.min(LEAF_MOST, sideWidth - columnStart(depth, side)));
  // A search sits in its page's column, a little in from the page's line, so the map never grows sideways as they open.
  const widthOf = (entry: Laid): number => {
    if (entry.node.search && entry.parent) return widthOf(entry.parent) - INDENT;
    return isRow(entry.node) ? leafWidth(entry.depth, entry.side) : boxOf(entry.depth, entry.side);
  };
  const xOf = (entry: Laid): number => {
    if (entry.node.search && entry.parent) return entry.side === 1 ? xOf(entry.parent) + INDENT : xOf(entry.parent);
    const start = columnStart(entry.depth, entry.side);
    return entry.side === 1 ? middle + CENTRE_W / 2 + GAP + start : middle - CENTRE_W / 2 - GAP - start - widthOf(entry);
  };
  const centreY = top + treeHeight / 2;
  return (
    <div ref={watch} className="w-full" data-map="pages">
      {openers.length ? (
        <div className="mb-3 flex justify-end">
          <Button variant="quiet" onClick={() => setOpen(allOpen ? new Set() : new Set(openers))} aria-pressed={allOpen}>
            {allOpen ? t("map.closeAll") : t("map.openAll")}
          </Button>
        </div>
      ) : null}
      {width > 0 ? (
        <HoverArea hover={hover} readout={(key) => { const node = nodes.get(key); return node ? <NodeReadout node={node} /> : null; }}>
          <div className="relative" style={{ height }}>
            {heads ? (
              <>
                <span className="absolute font-mono text-[11px] uppercase tracking-[0.15em] text-muted" style={{ left: 0, top: 0 }}>{heads[0]}</span>
                <span className="absolute text-right font-mono text-[11px] uppercase tracking-[0.15em] text-muted" style={{ right: 0, top: 0 }}>{heads[1]}</span>
              </>
            ) : null}
            <svg aria-hidden className="absolute inset-0" width={width} height={height}>
              {laid.map((entry) => {
                const right = entry.side === 1;
                const x = xOf(entry);
                if (entry.node.search && entry.parent) {
                  const page = entry.parent;
                  const guide = right ? xOf(page) + INDENT / 2 : xOf(page) + widthOf(page) - INDENT / 2;
                  const y = top + entry.middle;
                  return <path key={entry.node.key} d={`M ${guide} ${top + page.middle + 9} V ${y} H ${right ? x : x + widthOf(entry)}`} fill="none" stroke={CHART_COMPARATOR_GREY} strokeWidth={1} />;
                }
                const [fromX, fromY] = entry.parent
                  ? [right ? xOf(entry.parent) + widthOf(entry.parent) : xOf(entry.parent), top + entry.parent.middle]
                  : [right ? middle + CENTRE_W / 2 : middle - CENTRE_W / 2, centreY];
                return <path key={entry.node.key} d={curve(fromX, fromY, right ? x : x + widthOf(entry), top + entry.middle)} fill="none" stroke={CHART_COMPARATOR_GREY} strokeWidth={entry.depth === 1 ? 1.5 : 1.25} />;
              })}
            </svg>
            <Link href={centre.href} className="absolute flex items-center gap-2 rounded-[8px] bg-hover px-3 py-2 hover:bg-foreground/10" style={{ left: middle - CENTRE_W / 2, top: centreY - 20, width: CENTRE_W }}>
              {centre.host ? <SiteMark host={centre.host} owned small /> : <StatusMark status={centre.status ?? null} />}
              <span className="truncate text-[13px] font-medium text-foreground">{centre.name}</span>
            </Link>
            {laid.map((entry) => {
              const { node, depth } = entry;
              const right = entry.side === 1;
              const x = xOf(entry);
              const w = widthOf(entry);
              const y = top + entry.middle;
              if (isRow(node)) {
                // A page opens its searches under it with its own button, at the row's outer end; the name opens the page.
                const RowChevron = entry.open ? ChevronUp : ChevronDown;
                const rowWords = entry.open ? t("map.hideSearches", { name: node.name }) : t("map.showSearches", { name: node.name });
                const h = node.search ? SEARCH_H - 2 : 22;
                return (
                  <div key={node.key} className="absolute flex items-center gap-0.5" style={{ left: x, top: y - h / 2, width: w, height: h, flexDirection: right ? "row" : "row-reverse" }}>
                    <Link
                      href={node.href}
                      {...bind(node.key)}
                      className="flex min-w-0 flex-1 items-center gap-2 rounded-[6px] px-1.5 hover:bg-hover"
                      style={{ height: h, flexDirection: right ? "row" : "row-reverse" }}
                    >
                      <StatusMark status={node.status} />
                      <span className={`min-w-0 flex-1 truncate text-[13px] ${node.search ? "text-secondary" : "text-foreground"} ${right ? "" : "text-right"}`}>{node.name}</span>
                      {w >= FIGURE_ROOM ? <span className="shrink-0 font-mono text-[12px] text-secondary">{node.searches === null ? "–" : fmt(node.searches)}</span> : null}
                    </Link>
                    {node.children.length ? (
                      <Button variant="icon" onClick={() => setOpen(toggled(open, node.key))} aria-expanded={entry.open} aria-label={rowWords} title={rowWords} className="flex h-5 w-5 shrink-0 items-center justify-center p-0">
                        <RowChevron className="h-3.5 w-3.5" />
                      </Button>
                    ) : null}
                  </div>
                );
              }
              const Chevron = entry.open === right ? ChevronLeft : ChevronRight;
              const words = entry.open ? t("map.hidePages", { name: node.name }) : t("map.showPages", { name: node.name });
              const toggle = node.children.length ? (
                <Button variant="icon" onClick={(event) => { event.stopPropagation(); setOpen(toggled(open, node.key)); }} aria-expanded={entry.open} aria-label={words} title={words} className="flex h-5 w-5 shrink-0 items-center justify-center p-0">
                  <Chevron className="h-3.5 w-3.5" />
                </Button>
              ) : null;
              const boxH = depth === 1 ? 52 : 44;
              const counts = node.pages !== undefined
                ? (w >= 160 ? t("map.youHave", { have: node.haveCount ?? 0, pages: node.pages }) : t("map.youHaveShort", { have: node.haveCount ?? 0, pages: node.pages }))
                : node.children.length ? t("map.kindUnder", { kind: t(`kinds.${node.kind ?? "SELLS"}`), count: node.children.length }) : t(`kinds.${node.kind ?? "SELLS"}`);
              return (
                <div
                  key={node.key}
                  {...bind(node.key)}
                  onClick={() => { if (node.children.length) setOpen(toggled(open, node.key)); }}
                  className={`absolute flex flex-col justify-center gap-0.5 rounded-[8px] bg-hover px-2.5 text-left hover:bg-foreground/10 ${node.children.length ? "cursor-pointer" : ""}`}
                  style={{ left: x, top: y - boxH / 2, width: w, height: boxH }}
                >
                  <span className="flex items-center gap-1.5">
                    {right ? null : toggle}
                    <StatusMark status={node.status} />
                    <Link href={node.href} onClick={(event) => event.stopPropagation()} className={`min-w-0 flex-1 truncate font-medium text-foreground hover:underline ${depth === 1 ? "text-[13px]" : "text-[12px]"}`}>{node.name}</Link>
                    {right ? toggle : null}
                  </span>
                  <span className="truncate text-[11px] text-muted">{counts}</span>
                </div>
              );
            })}
          </div>
        </HoverArea>
      ) : null}
    </div>
  );
}
