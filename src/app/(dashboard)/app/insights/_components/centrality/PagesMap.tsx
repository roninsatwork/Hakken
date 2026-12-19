"use client";

import { useCallback, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { ChartTooltipRow } from "@/src/ui/components/charts/ChartTooltip";
import { MAP_HOME_COLOUR } from "@/src/ui/components/charts/chartPalette";
import { placeByClicks } from "@/src/ui/components/charts/clicksLayout";
import { cloudOf, hashToUnit, MAP_DOT_BUDGET, MIN_DOTS_PER_PAGE } from "@/src/ui/components/charts/constellationGeometry";
import { ConstellationMap, type MapNode, type MapWords } from "@/src/ui/components/charts/ConstellationMap";
import { TickSelect } from "@/src/ui/components/screens/TickSelect";
import { useQueryOrFailed } from "@/src/hooks/useQueryOrFailed";
import { formatNumber } from "../../../sites/_components/siteFormat";
import { TABLE_PAGE_KEY, useSetSiteParams, useSiteTicks } from "../../../sites/_components/useSiteParam";
import { drawnPages, isUnsorted, waysFromHome, type CentralityGroup, type CentralityPage } from "./centralityPages";
import { useCentralityLinks } from "./centralityHrefs";

/** Names on the map at once without pointing, and the longest (the plan's "Every limit"). */
export const MAP_NAMES = 14;
export const MAP_NAME_LETTERS = 34;
const NAMES = { most: MAP_NAMES, letters: MAP_NAME_LETTERS };
/** The biggest a page's dot gets, and a group's. */
const PAGE_DOT = 16;
const GROUP_DOT = 26;
/** A page with this many links is drawn as big as one gets. */
const LINKS_BIGGEST = 45;

export const rgbOf = (hex: string) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16)) as unknown as readonly [number, number, number];

/** The map's own words that don't change with what it shows. */
function useMapWords(): (of: "pages" | "groups") => Omit<MapWords, "summary" | "growLine"> {
  const t = useTranslations("insights.centrality.map");
  const tc = useTranslations("insights.centrality");
  const ui = useTranslations("common");
  return (of) => ({
    find: t(`${of}.find`), clear: ui("clearSearch"), grow: t(`${of}.grow`), growing: t("growing"), turnStop: t("turnStop"), turnStart: t("turnStart"), zoomIn: t("zoomIn"), zoomOut: t("zoomOut"), zoomReset: t("zoomReset"),
    fillWindow: t("fillWindow"), fillLeave: t("fillLeave"), scrollNudge: t("scrollNudge"), hint: t(`${of}.hint`), cardLabel: t(`${of}.cardLabel`), noMatch: tc(of === "pages" ? "table.noMatch" : "table.noGroup"), close: t("close"), open: t(`${of}.open`), joinedHeading: t(`${of}.joined`),
    onlyJoined: t(`${of}.only`), showEverything: t(`${of}.everything`), list: t(`${of}.list`),
  });
}

/**
 * A website's pages in 3D, or one group's (the Harmonic Centrality canvas, boards Site and Group): the home page in the
 * middle and a shell for each click from it, coloured by classification, bigger with more links. It moves as the Wiki map
 * does, as it's the same part (Anthony, 18 December 2026: "i want tthe same contols as teh wiki too"). Picking a page
 * reads the pages that link to it and lights their links.
 */
export function PagesMap({ siteId, host, pages, every, total, most, colours, nameOf, opening, classification }: {
  siteId: Id<"companyWebsites">;
  host: string;
  /** The pages this map is of, and every page of the website, which a page's way from home may pass through. */
  pages: readonly CentralityPage[];
  every: readonly CentralityPage[];
  /** How many pages a place is out of. */
  total: number;
  most: number;
  colours: ReadonlyMap<string, string>;
  nameOf: (kind: string) => string;
  /** The page it opens on, by its address. */
  opening: string | null;
  /** Whether it has the Classification menu: not on one group's map, where every page is in it. */
  classification: boolean;
}) {
  const t = useTranslations("insights.centrality.map");
  const tc = useTranslations("insights.centrality");
  const ts = useTranslations("sites.centrality");
  const words = useMapWords();
  const links = useCentralityLinks(siteId);
  // The page picked and the classifications ticked are in the address, so the way back from a page finds the map as it was.
  const setParams = useSetSiteParams();
  const tablePage = useSearchParams().get(TABLE_PAGE_KEY);
  const [first] = useState(() => (opening && pages.some((page) => page.page === opening) ? opening : null));
  const drawn = useMemo(() => drawnPages(pages, every.find((page) => page.depth === 0), most, first), [pages, every, most, first]);
  const [picked, setPicked] = useState<string | null>(first);
  const pick = (page: string | null) => {
    setPicked(page);
    setParams({ page, [TABLE_PAGE_KEY]: tablePage });
  };
  const linkersRead = useQueryOrFailed(api.insightsCentrality.pageCentralityLinkers, picked ? { siteId, page: picked } : "skip");
  const linkers = linkersRead === "FAILED" ? undefined : linkersRead;
  const kinds = useMemo(() => [...new Set(drawn.filter((page) => page.depth !== 0).map((page) => page.kind))].sort((left, right) => Number(isUnsorted(left)) - Number(isUnsorted(right)) || nameOf(left).localeCompare(nameOf(right))), [drawn, nameOf]);
  const [ticks, setTicks] = useSiteTicks("map");
  const off = useMemo(() => new Set(ticks === null ? [] : kinds.filter((kind) => !ticks.includes(kind))), [ticks, kinds]);

  const { nodes, edges, at } = useMemo(() => {
    const from = waysFromHome(drawn, every);
    const places = placeByClicks(drawn.map((page, index) => ({ id: page.page, depth: page.depth, from: from[index] })));
    const budget = Math.max(MIN_DOTS_PER_PAGE, Math.floor(MAP_DOT_BUDGET / drawn.length));
    const order = drawn.map((_, index) => index).sort((left, right) => (drawn[left].depth ?? Infinity) - (drawn[right].depth ?? Infinity) || drawn[right].links - drawn[left].links || left - right);
    const rank = new Map(order.map((index, position) => [index, position]));
    return {
      at: new Map(drawn.map((page, index) => [page.page, index])),
      nodes: drawn.map((page, index): MapNode => {
        const home = page.depth === 0;
        const shown = Math.min(page.links, LINKS_BIGGEST);
        return {
          id: page.page,
          title: home ? tc("home") : page.page,
          colour: rgbOf(home ? MAP_HOME_COLOUR : colours.get(page.kind) ?? MAP_HOME_COLOUR),
          p: places[index],
          dots: cloudOf(page.page, Math.min(budget, home ? 150 : 14 + shown * 2), home ? 46 : 12 + Math.sqrt(shown) * 4),
          size: home ? 1.9 : 0.75 + shown / LINKS_BIGGEST,
          rank: rank.get(index)!,
          // A page nothing links to is always named, and drawn as a ring.
          always: home || page.noLinks === "NONE",
          hollow: page.noLinks === "NONE",
        };
      }),
      edges: from.flatMap((before, index) => (before < 0 ? [] : [[before, index, hashToUnit(drawn[index].page, 7)] as const])),
    };
  }, [drawn, every, colours, tc]);

  const joinedTo = useCallback((index: number) => (drawn[index]?.page === picked ? (linkers ?? []).flatMap((link) => at.get(link.page) ?? []) : []), [drawn, picked, linkers, at]);
  const hidden = useCallback((index: number) => drawn[index].depth !== 0 && off.has(drawn[index].kind), [drawn, off]);
  const kindOf = (index: number) => (drawn[index].depth === 0 ? tc("home") : nameOf(drawn[index].kind));
  const clicksFrom = (page: CentralityPage) => (page.depth === null ? t("noWay") : page.depth === 0 ? tc("home") : t("fromHome", { count: page.depth }));
  const cardLine = (index: number) => {
    const page = drawn[index];
    const here = joinedTo(index).length;
    return (
      <>
        {t("pages.line", { away: clicksFrom(page), links: page.links, rank: page.rank, total: formatNumber(total) })}
        {linkers && page.links > here ? <> {t("pages.onMap", { count: here })}</> : null}
      </>
    );
  };

  return (
    <ConstellationMap
      nodes={nodes}
      edges={edges}
      joinedTo={joinedTo}
      lines="ways"
      names={NAMES}
      markerMost={PAGE_DOT}
      opening={first}
      onPick={pick}
      tabled
      joinedNote={picked && linkersRead === undefined ? t("loading") : picked && linkersRead === "FAILED" ? t("loadFailed") : null}
      hidden={hidden}
      kindOf={kindOf}
      hrefOf={(index) => links.page(drawn[index].key)}
      cardLine={cardLine}
      readout={(index) => {
        const page = drawn[index];
        return (
          <>
            <ChartTooltipRow colour={`rgb(${nodes[index].colour.join(", ")})`} value={ts("placeOf", { place: page.rank, pages: formatNumber(total) })} label={ts("boxes.centrality")} />
            <ChartTooltipRow value={formatNumber(page.links)} label={ts("boxes.links")} />
            <ChartTooltipRow value={formatNumber(page.depth)} label={ts("boxes.depth")} />
            {page.clicks === null ? null : <ChartTooltipRow value={formatNumber(page.clicks)} label={tc("columns.clicks")} />}
            <ChartTooltipRow value={nameOf(page.kind)} label={tc("columns.kind")} />
          </>
        );
      }}
      filters={classification && kinds.length > 1 ? (
        <TickSelect
          label={tc("columns.kind")}
          choices={kinds.map((kind) => ({ key: kind, label: nameOf(kind), colour: colours.get(kind) }))}
          ticked={kinds.filter((kind) => !off.has(kind))}
          onChange={setTicks}
          everyWord={tc("every")}
          align="end"
        />
      ) : null}
      words={{ ...words("pages"), summary: t("pages.summary", { host, pages: drawn.length }), growLine: (shown) => t("pages.growLine", { shown, total: drawn.length }) }}
    />
  );
}

/** A big website's groups in 3D (the canvas's board Big): a dot for each classification, bigger with more pages. */
export function GroupsMap({ siteId, host, groups, home, colours, nameOf }: {
  siteId: Id<"companyWebsites">;
  host: string;
  groups: readonly CentralityGroup[];
  home: CentralityPage | undefined;
  colours: ReadonlyMap<string, string>;
  nameOf: (kind: string) => string;
}) {
  const t = useTranslations("insights.centrality.map");
  const tc = useTranslations("insights.centrality");
  const ts = useTranslations("sites.centrality");
  const words = useMapWords();
  const links = useCentralityLinks(siteId);
  const shown = useMemo(() => [null, ...groups], [groups]);
  const at = useMemo(() => new Map(shown.map((group, index) => [group?.kind ?? "", index])), [shown]);
  const { nodes, edges } = useMemo(() => {
    const biggest = Math.max(...groups.map((group) => group.pages), 1);
    // Round home by the middle page's clicks: 1 click on the first shell, more on the next.
    const places = placeByClicks(shown.map((group) => ({ id: group?.kind ?? "/", depth: group ? Math.min(Math.max(group.depth ?? 3, 1), 3) : 0, from: group ? 0 : -1 })));
    return {
      nodes: shown.map((group, index): MapNode => {
        const size = group ? Math.sqrt(group.pages / biggest) : 0;
        return {
          id: group?.kind ?? "/",
          title: group ? nameOf(group.kind) : tc("home"),
          colour: rgbOf(group ? colours.get(group.kind) ?? MAP_HOME_COLOUR : MAP_HOME_COLOUR),
          p: places[index],
          dots: cloudOf(group?.kind ?? "/", group ? 60 + Math.round(size * 340) : 150, group ? 22 + size * 46 : 46),
          size: group ? 1.2 + size * 2.4 : 1.9,
          rank: index,
          always: true,
        };
      }),
      edges: shown.flatMap((group, index) => (!group ? [] : [...(group.nearHome ? [0] : []), ...group.from.map((kind) => at.get(kind)!)].map((from) => [from, index, hashToUnit(`${group.kind}${from}`, 7)] as const))),
    };
  }, [groups, shown, at, colours, nameOf, tc]);
  const joinedTo = useCallback((index: number) => { const group = shown[index]; return group ? group.from.flatMap((kind) => at.get(kind) ?? []) : []; }, [shown, at]);

  return (
    <ConstellationMap
      nodes={nodes}
      edges={edges}
      joinedTo={joinedTo}
      lines="joins"
      names={NAMES}
      markerMost={GROUP_DOT}
      tabled
      kindOf={(index) => (shown[index] ? tc("group") : tc("home"))}
      hrefOf={(index) => { const group = shown[index]; return group ? links.group(group.kind) : links.page(home?.key ?? "/"); }}
      cardLine={(index) => { const group = shown[index]; return group ? group.depth === null ? t("groups.lineNoWay", { pages: group.pages }) : t("groups.line", { pages: group.pages, away: t("usually", { count: group.depth }) }) : `${tc("home")}.`; }}
      readout={(index) => {
        const group = shown[index];
        return group ? (
          <>
            <ChartTooltipRow colour={colours.get(group.kind)} value={formatNumber(group.pages)} label={tc("columns.pages")} />
            <ChartTooltipRow value={formatNumber(group.depth)} label={tc("columns.depthMiddle")} />
            <ChartTooltipRow value={formatNumber(group.links)} label={ts("boxes.links")} />
            {group.clicks === null ? null : <ChartTooltipRow value={formatNumber(group.clicks)} label={tc("columns.clicks")} />}
          </>
        ) : null;
      }}
      filters={null}
      words={{ ...words("groups"), summary: t("groups.summary", { host, groups: groups.length }), growLine: (count) => t("groups.growLine", { shown: Math.min(count, groups.length), total: groups.length }) }}
    />
  );
}
