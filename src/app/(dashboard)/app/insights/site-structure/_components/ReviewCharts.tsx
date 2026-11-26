"use client";

import { ChartCard } from "@/src/ui/components/screens/ChartCard";
import { HundredGrid, type HundredGroup } from "@/src/ui/components/screens/HundredGrid";
import { MirrorBars, type MirrorBar, type MirrorZone } from "@/src/ui/components/screens/MirrorBars";
import { PageMap, type PageMapBox } from "@/src/ui/components/screens/PageMap";
import { ChangeBars, type ChangeBar } from "@/src/ui/components/screens/ChangeBars";
import { AgainstBars, type AgainstRow } from "@/src/ui/components/screens/AgainstBars";
import { KindBars, type KindBarsRow } from "@/src/app/(dashboard)/app/_components/KindBars";
import { SiteTreemap, type SiteTreemapItem } from "@/src/app/(dashboard)/app/sites/_components/SiteTreemap";
import { SiteScatterChart, type SiteScatterGroup } from "@/src/app/(dashboard)/app/sites/_components/SiteCharts";
import {
  CHART_SERIES_ORANGE as ORANGE, CHART_SERIES_BLUE as BLUE, CHART_SERIES_TEAL as TEAL, CHART_SERIES_VIOLET as VIOLET,
  CHART_SERIES_AMBER as AMBER, CHART_COMPARATOR_GREY as GREY, CHART_SERIES_SLATE as SLATE,
} from "@/src/ui/components/charts/chartPalette";
import { OTHER_SECTION, type SectionFacts, type StructureFacts } from "@/convex/utils/structureReview";
import type { PlanWords } from "@/convex/utils/structureReviewWords";

/**
 * The site structure review's charts (site-structure-review-plan-2026-11-26.md; Anthony, 26 November 2026: "the pages
 * are really boring we need to create charts"): each worked out once from the review's saved facts as a spec, then
 * drawn on screen with the kit's chart parts, hovers and all, and printed in the PDF from the same spec
 * (`ReviewPdf.tsx`). The specs are the canvas's, drawn first (version 8), with every word from the screen's dictionary.
 */

/** The screen's words for the charts, as `usePlatformTranslations("insights.structure.charts")` gives them. */
export type ChartWords = (key: string, values?: Record<string, string | number>) => string;
/** How the screen writes a number, a position and a day. */
export type Say = { n: (value: number) => string; position: (value: number | null) => string; day: (day: string) => string; money: (hundredths: number) => string };

type Line = { value: string; label: string };
export type GridSpec = { kind: "grid"; title: string; hint: string; nowLabel: string; wasLabel: string; label: string; groups: Array<HundredGroup & { was: string; readout: Line[] }> };
export type TreeSpec = { kind: "tree"; title: string; hint: string; items: SiteTreemapItem[] };
export type BarsSpec = { kind: "bars"; title: string; hint: string; colours: string[]; key: string[]; rows: Array<KindBarsRow & { line: string }> };
export type MirrorSpec = { kind: "mirror"; title: string; hint: string; zones: MirrorZone[]; topLabel: string; bottomLabel: string; bars: MirrorBar[] };
export type MapSpec = { kind: "map"; title: string; hint: string; more: string; fewer: string; boxes: PageMapBox[] };
export type MovesSpec = { kind: "moves"; title: string; hint: string; lost: string; gained: string; rows: ChangeBar[] };
export type DotsSpec = { kind: "dots"; title: string; hint: string; x: string; y: string; groups: SiteScatterGroup[] };
export type AgainstSpec = { kind: "against"; title: string; hint: string; nowKey: string; usualKey: string; rows: AgainstRow[] };
export type Spec = GridSpec | TreeSpec | BarsSpec | MirrorSpec | MapSpec | MovesSpec | DotsSpec | AgainstSpec;

/** The grid's colours, a group each in turn. */
export const SQUARES = [ORANGE, BLUE, TEAL, VIOLET, AMBER, GREY];
/** The page map's two colours, as `PageMap` draws them. */
export const MAP_COLOURS = { more: ORANGE, fewer: SLATE };

/** Whole numbers that add up to exactly `cells`, the largest remainders first. */
export function outOfTotal(values: readonly number[], cells = 100): number[] {
  const whole = values.reduce((sum, value) => sum + value, 0);
  if (whole <= 0) return values.map(() => 0);
  const exact = values.map((value) => (cells * value) / whole);
  const counts = exact.map(Math.floor);
  let spare = cells - counts.reduce((sum, value) => sum + value, 0);
  for (const { at } of exact.map((value, at) => ({ at, left: value - Math.floor(value), value })).sort((a, b) => b.left - a.left || b.value - a.value || a.at - b.at)) {
    if (spare <= 0) break;
    counts[at] += 1;
    spare -= 1;
  }
  return counts;
}

const pageNames = (facts: StructureFacts) => new Map(facts.pages.map((page) => [page.path, page.name]));

export function typesSpec(facts: StructureFacts, t: ChartWords, say: Say): GridSpec {
  const shown = facts.types.filter((type) => type.clicks > 0);
  const counts = outOfTotal(shown.map((type) => type.clicks));
  return {
    kind: "grid", title: t("types.title"), label: t("types.label"), nowLabel: t("types.now"), wasLabel: t("types.was"),
    hint: t("types.hint", { from: say.day(facts.span.from), to: say.day(facts.span.to) }),
    groups: shown.map((type, at) => ({
      key: type.type, name: t(`types.names.${type.type}`), count: counts[at], colour: SQUARES[at % SQUARES.length], was: say.position(type.position),
      readout: [
        { value: t("readoutShare", { share: counts[at] }), label: t("readout.ofClicks") },
        { value: say.n(type.pages), label: t("readout.pagesShown") },
        { value: say.position(type.position), label: t("readout.position") },
      ],
    })),
  };
}

export function classesSpec(facts: StructureFacts, t: ChartWords, say: Say): TreeSpec | null {
  if (facts.classes.length === 0) return null;
  const most = Math.max(...facts.classes.map((kind) => kind.clicks), 1);
  const counts = outOfTotal(facts.classes.map((kind) => kind.clicks));
  return {
    kind: "tree", title: t("classes.title"), hint: t("classes.hint"),
    items: facts.classes.map((kind, at) => ({
      id: kind.id, name: kind.name, value: kind.clicks, shade: kind.clicks / most, caption: t("readoutShare", { share: counts[at] }),
      readout: [{ value: t("readoutShare", { share: counts[at] }), label: t("readout.ofClicks") }, { value: say.position(kind.position), label: t("readout.position") }],
    })),
  };
}

export function pairsSpec(facts: StructureFacts, t: ChartWords): BarsSpec | null {
  if (facts.pairs.length === 0) return null;
  const most = Math.max(...facts.pairs.map((pair) => pair.share), 1);
  return {
    kind: "bars", title: t("pairs.title"), hint: t("pairs.hint"), colours: [BLUE], key: [t("pairs.key")],
    rows: facts.pairs.map((pair) => ({
      key: pair.kind, label: t(`pairs.names.${pair.kind}`), href: "#sharing", shares: [pair.share / most], line: t("pairs.line", { share: Math.round(pair.share) }),
      readout: [{ value: t("readoutShare", { share: Math.round(pair.share) }), label: t("readout.ofShared") }],
    })),
  };
}

export function gapsSpec(facts: StructureFacts, t: ChartWords, say: Say): BarsSpec | null {
  if (facts.gaps.length === 0) return null;
  const most = Math.max(...facts.gaps.map((gap) => gap.searches), 1);
  return {
    kind: "bars", title: t("gaps.title"), hint: t("gaps.hint", { sale: facts.saleWord }), colours: [BLUE], key: [t("gaps.key")],
    rows: facts.gaps.map((gap) => ({
      key: gap.keyword, label: gap.keyword, href: "#gaps", shares: [gap.searches / most],
      line: t("gaps.line", { searches: say.n(gap.searches), position: say.position(gap.position) }),
      readout: [{ value: say.n(gap.searches), label: t("readout.searches") }, { value: say.position(gap.position), label: t("readout.position") }],
    })),
  };
}

/** A chart's title for a section: its Classification's name, or the words for the pages with none, or for every page. */
function sectionTitle(t: ChartWords, chart: "mirror" | "map" | "moves", section: SectionFacts, name: string, sections: number): string {
  if (section.id !== OTHER_SECTION) return t(`${chart}.title`, { name });
  return sections === 1 ? t(`${chart}.onlyTitle`) : t(`${chart}.otherTitle`);
}

export function mirrorSpec(section: SectionFacts, name: string, t: ChartWords, say: Say, sections = 2): MirrorSpec | null {
  if (section.mirror.every((bar) => bar.keywords === 0)) return null;
  return {
    kind: "mirror", title: sectionTitle(t, "mirror", section, name, sections), hint: t("mirror.hint"), topLabel: t("readoutKeywords"), bottomLabel: t("readoutClicks"),
    zones: [{ upTo: "3", name: t("mirror.top3") }, { upTo: "10", name: t("mirror.page1") }, { upTo: "31+", name: t("mirror.page2") }],
    bars: section.mirror.map((bar) => ({
      key: bar.band, label: bar.band, heading: /-|\+/.test(bar.band) ? t("mirror.many", { place: bar.band }) : t("mirror.one", { place: bar.band }), top: bar.keywords, bottom: bar.clicks,
      readout: [{ value: say.n(bar.keywords), label: t("readout.keywords") }, { value: say.n(bar.clicks), label: t("readout.clicks") }],
    })),
  };
}

export function mapSpec(facts: StructureFacts, section: SectionFacts, name: string, t: ChartWords, say: Say): MapSpec | null {
  if (!facts.recent || !facts.before || section.map.length === 0) return null;
  const byPath = new Map(facts.pages.map((page) => [page.path, page]));
  const boxes = section.map.flatMap((path) => {
    const page = byPath.get(path);
    if (!page) return [];
    return [{
      id: path, name: page.name, size: page.impressions, now: page.recent ?? 0, before: page.before, figure: t("map.figure", { clicks: page.recent ?? 0 }),
      readout: [
        { value: say.n(page.recent ?? 0), label: t("map.recent") }, { value: say.n(page.before ?? 0), label: t("map.before") },
        { value: say.n(page.impressions), label: t("readout.impressions") }, { value: say.position(page.position), label: t("readout.position") },
      ],
    }];
  });
  return { kind: "map", title: sectionTitle(t, "map", section, name, facts.sections.length), hint: t("map.hint"), more: t("map.more"), fewer: t("map.fewer"), boxes };
}

export function movesSpec(facts: StructureFacts, section: SectionFacts, name: string, t: ChartWords, say: Say): MovesSpec | null {
  if (section.moves.length === 0) return null;
  const byPath = new Map(facts.pages.map((page) => [page.path, page]));
  const rows = section.moves.flatMap((path) => {
    const page = byPath.get(path);
    if (!page) return [];
    const now = page.recent ?? 0, was = page.before ?? 0;
    return [{ key: path, label: page.name, detail: `${say.n(was)} → ${say.n(now)}`, change: now - was, hover: t("moves.hover", { name: page.name, before: say.n(was), now: say.n(now) }) }];
  });
  return { kind: "moves", title: sectionTitle(t, "moves", section, name, facts.sections.length), hint: t("moves.hint"), lost: t("moves.lost"), gained: t("moves.gained"), rows };
}

export function dotsSpec(facts: StructureFacts, t: ChartWords, say: Say): DotsSpec | null {
  if (!facts.analytics) return null;
  const point = (page: StructureFacts["pages"][number]) => ({ x: page.visits, y: page.sales, label: page.name });
  const sold = facts.pages.filter((page) => page.visits > 0 && page.sales > 0);
  const posts = sold.filter((page) => page.type === "ARTICLE");
  if (posts.length === 0) return null;
  const sale = facts.saleWord;
  return {
    kind: "dots", title: t("dots.title", { sale }), hint: t("dots.hint", { sale, from: say.day(facts.analytics.from), to: say.day(facts.analytics.to) }),
    x: t("dots.x"), y: t("dots.y", { sale }),
    groups: [
      { key: "posts", name: t("dots.posts"), colour: ORANGE, points: posts.map(point) },
      { key: "others", name: t("dots.others"), colour: BLUE, points: sold.filter((page) => page.type !== "ARTICLE").map(point) },
    ],
  };
}

export function sellsSpec(facts: StructureFacts, t: ChartWords, say: Say): AgainstSpec | null {
  if (!facts.analytics || facts.sells.pages.length === 0 || facts.totals.visits === 0) return null;
  const names = pageNames(facts);
  const byPath = new Map(facts.pages.map((page) => [page.path, page]));
  const usual = (100 * facts.totals.sales) / facts.totals.visits;
  const sale = facts.saleWord;
  return {
    kind: "against", title: t("sells.title", { sale }), nowKey: t("sells.thisPage"), usualKey: t("sells.yours"),
    hint: t("sells.hint", { sale, usual: say.n(facts.sells.usual ?? 0), from: say.day(facts.analytics.from), to: say.day(facts.analytics.to) }),
    rows: facts.sells.pages.flatMap((path) => {
      const page = byPath.get(path);
      if (!page || page.visits === 0) return [];
      return [{
        key: path, label: names.get(path) ?? path, now: (100 * page.sales) / page.visits, usual,
        nowWord: page.sales > 0 ? t("sells.now", { visits: say.n(Math.round(page.visits / page.sales)) }) : t("sells.none"),
        usualWord: t("sells.usual", { sale, sold: page.sales, visits: page.visits }),
        readout: [{ value: say.n(page.visits), label: t("readout.visits") }, { value: say.n(page.sales), label: t("readout.sold", { sale }) }, { value: say.money(page.worth), label: t("readout.worth") }],
      }];
    }),
  };
}

export function filtersSpec(facts: StructureFacts, t: ChartWords, say: Say): GridSpec | null {
  if (facts.filters.kinds.length === 0) return null;
  const counts = outOfTotal(facts.filters.kinds.map((kind) => kind.pages));
  return {
    kind: "grid", title: t("filters.title"), label: t("filters.label"), nowLabel: t("filters.now"), wasLabel: t("filters.was"), hint: t("filters.hint"),
    groups: facts.filters.kinds.map((kind, at) => ({
      key: kind.name, name: kind.name, count: counts[at], colour: SQUARES[at % SQUARES.length], was: kind.name,
      readout: [{ value: say.n(kind.pages), label: t("readout.pages") }, { value: t("readoutShare", { share: counts[at] }), label: t("readout.ofEndings") }],
    })),
  };
}

export function planSpec(plan: PlanWords, t: ChartWords, say: Say, whenOf: (when: string) => string): BarsSpec | null {
  const shown = plan.steps.filter((step) => step.searches !== null && step.searches > 0);
  if (shown.length === 0) return null;
  const most = Math.max(...shown.map((step) => step.searches ?? 0), 1);
  return {
    kind: "bars", title: t("plan.title"), hint: t("plan.hint"), colours: [BLUE], key: [t("plan.key")],
    rows: shown.map((step) => ({
      key: String(step.at), label: step.title, href: `#step-${step.at}`, shares: [(step.searches ?? 0) / most],
      line: t("plan.line", { step: step.at, when: whenOf(step.when), searches: say.n(step.searches ?? 0) }),
      readout: [{ value: say.n(step.searches ?? 0), label: t("readout.searches") }],
    })),
  };
}

/** A spec drawn on screen with the kit's own chart parts, in a `ChartCard`. */
export function ReviewChart({ spec }: { spec: Spec }) {
  return (
    <ChartCard title={spec.title} hint={spec.hint}>
      {spec.kind === "grid" ? (
        <HundredGrid groups={spec.groups.map((group) => ({ ...group, was: <span className="font-mono">{group.was}</span> }))} nowLabel={spec.nowLabel} wasLabel={spec.wasLabel} label={spec.label} />
      ) : spec.kind === "tree" ? (
        <SiteTreemap items={spec.items} height={340} />
      ) : spec.kind === "bars" ? (
        <KindBars rows={spec.rows} colours={spec.colours} shown={spec.colours.map(() => true)}>
          <ChartKey items={spec.key.map((word, at) => [spec.colours[at], word])} />
        </KindBars>
      ) : spec.kind === "mirror" ? (
        <MirrorBars bars={spec.bars} zones={spec.zones} topLabel={spec.topLabel} bottomLabel={spec.bottomLabel} />
      ) : spec.kind === "map" ? (
        <div className="flex flex-col gap-3">
          <PageMap boxes={spec.boxes} height={380} />
          <ChartKey items={[[MAP_COLOURS.more, spec.more], [MAP_COLOURS.fewer, spec.fewer]]} />
        </div>
      ) : spec.kind === "moves" ? (
        <ChangeBars rows={spec.rows} lostLabel={spec.lost} gainedLabel={spec.gained} />
      ) : spec.kind === "dots" ? (
        <SiteScatterChart groups={spec.groups} xLabel={spec.x} yLabel={spec.y} scale="tight" height={360} />
      ) : (
        <AgainstBars rows={spec.rows} nowKey={spec.nowKey} usualKey={spec.usualKey} />
      )}
    </ChartCard>
  );
}

/** A chart's key: a square of each colour and what it means. */
function ChartKey({ items }: { items: Array<[string, string]> }) {
  return (
    <div className="flex flex-wrap items-center gap-5 px-2 pt-2 text-[12px] text-secondary">
      {items.map(([colour, word]) => (
        <span key={word} className="inline-flex items-center gap-1.5">
          <span className="inline-block h-3 w-3 rounded-[3px]" style={{ backgroundColor: colour }} />
          {word}
        </span>
      ))}
    </div>
  );
}
