"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { ChartReadoutTable } from "@/src/ui/components/charts/ChartReadoutTable";
import { CHART_COMPARATOR_GREY } from "@/src/ui/components/charts/chartPalette";
import { SITE_SERIES_COLOURS } from "@/src/ui/components/charts/SiteCharts";
import { useElementWidth } from "@/src/hooks/useElementWidth";
import { HoverArea, useHoverReadout } from "../../../sites/_components/HoverReadout";
import { StatusMark, type MapStatus } from "./PageMindMap";
import { curve } from "./mindLayout";

/**
 * The links a page on a map should get and give, drawn as a chart (Topical Maps, the full map's Write board, agreed 11 December
 * 2026; new to the kit): the pages that should link to it on the left, the page in the middle, the pages it should link to on
 * the right. A line is solid blue when the website has the link and grey when it's to add. Every box opens its page, and
 * pointing at one shows the link's words. Drawn in real pixels at the measured width, so it never stretches.
 */

export type LinkEnd = { key: string; name: string; href: string; status: MapStatus; words: string; have: boolean };

const ROW_H = 40;
const MIDDLE_W = 240;
const HEAD_H = 32;

export function LinkChart({ page, into, out }: { page: { name: string; status: MapStatus }; into: readonly LinkEnd[]; out: readonly LinkEnd[] }) {
  const t = useTranslations("insights.topicalMaps.links");
  const [watch, width] = useElementWidth();
  const { hover, bind } = useHoverReadout<string>();
  const rows = Math.max(into.length, out.length, 1);
  const height = rows * ROW_H + HEAD_H + 8;
  const boxW = Math.max(120, Math.min(280, (width - MIDDLE_W) / 2 - 48));
  const middle = width / 2;
  const yOf = (count: number, at: number) => HEAD_H + ((rows - count) * ROW_H) / 2 + at * ROW_H + ROW_H / 2;
  const centreY = HEAD_H + (rows * ROW_H) / 2;
  const ends = new Map<string, LinkEnd & { side: "in" | "out" }>();
  into.forEach((end) => ends.set(`in:${end.key}`, { ...end, side: "in" }));
  out.forEach((end) => ends.set(`out:${end.key}`, { ...end, side: "out" }));
  const stroke = (have: boolean) => (have ? SITE_SERIES_COLOURS[1] : CHART_COMPARATOR_GREY);
  const boxes = [
    ...into.map((end, at) => ({ end, key: `in:${end.key}`, left: 0, y: yOf(into.length, at) })),
    ...out.map((end, at) => ({ end, key: `out:${end.key}`, left: width - boxW, y: yOf(out.length, at) })),
  ];
  return (
    <div ref={watch} className="w-full" data-chart="links">
      {width > 0 ? (
        <HoverArea hover={hover} readout={(key) => {
          const end = ends.get(key);
          if (!end) return null;
          const [from, to] = end.side === "in" ? [end.name, page.name] : [page.name, end.name];
          return (
            <ChartReadoutTable
              heading={t("from", { from, to })}
              note={end.have ? t("haveIt") : t("toAdd")}
              columns={[{ key: "words", label: t("words") }]}
              rows={[{ key, name: from, cells: { words: { text: end.words } } }]}
            />
          );
        }}>
          <div className="relative" style={{ height }}>
            <span className="absolute font-mono text-[11px] uppercase tracking-[0.15em] text-muted" style={{ left: 0, top: 0 }}>{t("toIt")}</span>
            <span className="absolute text-right font-mono text-[11px] uppercase tracking-[0.15em] text-muted" style={{ right: 0, top: 0 }}>{t("fromIt")}</span>
            <svg aria-hidden className="absolute inset-0" width={width} height={height}>
              {into.map((end, at) => <path key={end.key} d={curve(boxW, yOf(into.length, at), middle - MIDDLE_W / 2, centreY)} fill="none" stroke={stroke(end.have)} strokeWidth={1.5} />)}
              {out.map((end, at) => <path key={end.key} d={curve(middle + MIDDLE_W / 2, centreY, width - boxW, yOf(out.length, at))} fill="none" stroke={stroke(end.have)} strokeWidth={1.5} />)}
            </svg>
            <div className="absolute flex items-center gap-2 rounded-[8px] bg-hover px-3 py-2" style={{ left: middle - MIDDLE_W / 2, top: centreY - 18, width: MIDDLE_W }}>
              <StatusMark status={page.status} />
              <span className="truncate text-[13px] font-medium text-foreground">{page.name}</span>
            </div>
            {boxes.map(({ end, key, left, y }) => (
              <Link key={key} href={end.href} {...bind(key)} className="absolute flex items-center gap-2 rounded-[6px] bg-hover px-2.5 hover:bg-foreground/10" style={{ left, top: y - 14, width: boxW, height: 28 }}>
                <StatusMark status={end.status} />
                <span className="min-w-0 flex-1 truncate text-[13px] text-foreground">{end.name}</span>
              </Link>
            ))}
          </div>
        </HoverArea>
      ) : null}
    </div>
  );
}
