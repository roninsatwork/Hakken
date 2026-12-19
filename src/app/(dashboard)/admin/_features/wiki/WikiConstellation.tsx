"use client";

import { useCallback, useMemo } from "react";
import { useTranslations } from "next-intl";
import { ConstellationMap, type MapNode } from "@/src/ui/components/charts/ConstellationMap";
import { WIKI_KIND_RGB } from "@/src/ui/components/charts/chartPalette";
import { KIND_ORDER, type Constellation } from "./constellationGeometry";

const colourOf = (kind: string) => WIKI_KIND_RGB[kind] ?? WIKI_KIND_RGB.SOURCE;

/**
 * The wiki as a living constellation (Anthony, 2026-11-12, in the upstream framework: "give it more of a particle feel";
 * brought over on 2026-11-21, wiki-sonae-catch-up-plan-2026-11-21.md, S3): every page a small cloud in its kind's colour,
 * sized by how linked and how used it is, every link a faint line. Pointing at a page lights it and the pages it's joined
 * to. Watch it grow replays the wiki filling up in the order it learned its pages. The drawing and the controls are
 * `ConstellationMap`, shared with Insights since 19 December 2026; the key names every colour in words.
 */
export function WikiConstellation({ constellation, basePath }: { constellation: Constellation; basePath: string }) {
  const t = useTranslations("aiPages");
  const common = useTranslations("common");
  const { nodes, edges, neighbours } = constellation;
  const drawn = useMemo<MapNode[]>(() => nodes.map((node) => ({ id: node.pageId, title: node.title, colour: colourOf(node.kind), p: node.p, dots: node.dots, size: node.size, rank: node.rank })), [nodes]);
  const joinedTo = useCallback((index: number) => neighbours[index] ?? [], [neighbours]);
  const counts = useMemo(() => {
    const byKind = new Map<string, number>();
    for (const node of nodes) byKind.set(node.kind, (byKind.get(node.kind) ?? 0) + 1);
    return byKind;
  }, [nodes]);

  return (
    <ConstellationMap
      nodes={drawn}
      edges={edges}
      joinedTo={joinedTo}
      lines="joins"
      kindOf={(index) => t(`kinds.${nodes[index].kind}`)}
      figures={(index) => <>{t(`kinds.${nodes[index].kind}`)} · {t("map.joinedTo", { count: neighbours[index].length })}</>}
      hrefOf={(index) => `${basePath}/${nodes[index].pageId}`}
      cardLine={(index) => t("map.cardLine", { used: nodes[index].usage })}
      legend={
        <ul aria-label={t("map.legend")} className="flex flex-wrap gap-x-[18px] gap-y-1.5">
          {KIND_ORDER.filter((kind) => counts.has(kind)).map((kind) => (
            <li key={kind} className="flex items-center gap-1.5 text-[13px] text-secondary">
              {/* Round on purpose: the map's own dot for this kind of page. */}
              <span aria-hidden="true" className="h-2 w-2 rounded-full" style={{ backgroundColor: `rgb(${colourOf(kind).join(", ")})` }} />
              {t(`kinds.${kind}`)}
              <span className="tabular-nums text-muted">{counts.get(kind)}</span>
            </li>
          ))}
        </ul>
      }
      words={{
        summary: t("map.summary", { pages: nodes.length, links: edges.length }), find: t("map.find"), clear: common("clearSearch"), grow: t("map.grow"), growing: t("map.growing"),
        growLine: (shown) => t("map.growLine", { shown, total: nodes.length }), turnStop: t("map.turnStop"), turnStart: t("map.turnStart"), zoomIn: t("map.zoomIn"), zoomOut: t("map.zoomOut"),
        zoomReset: t("map.zoomReset"), fillWindow: t("map.fillWindow"), fillLeave: t("map.fillLeave"), scrollNudge: t("map.scrollNudge"), hint: t("map.hint"), cardLabel: t("map.cardLabel"), noMatch: t("map.noMatch"),
        close: t("map.close"), open: t("map.openPage"), joinedHeading: t("map.joinedHeading"), onlyJoined: t("map.onlyNeighbours"), showEverything: t("map.showEverything"), list: t("map.pagesList"),
      }}
    />
  );
}
