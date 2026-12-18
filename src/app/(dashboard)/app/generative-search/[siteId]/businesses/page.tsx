"use client";

import { useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { useLocale, useTranslations } from "next-intl";
import { Store } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { generativeBusinessPath } from "@/convex/utils/generativeSearchPaths";
import { shareSees } from "@/convex/utils/sees/aiAnswers";
import { businessesSeen } from "@/convex/utils/sees/eyeData/generativeSearch";
import { wordStartMatcher } from "@/convex/utils/wordStarts";
import { Change, ChangeLine } from "@/src/ui/components/screens/Change";
import { DataTable } from "@/src/ui/components/screens/DataTable";
import { Figure, FigureRow } from "@/src/ui/components/screens/Figure";
import { PageHeader } from "@/src/ui/components/screens/PageHeader";
import { TableBar } from "@/src/ui/components/screens/TableBar";
import { TagLabel } from "@/src/ui/components/screens/TagLabel";
import { TickSelect } from "@/src/ui/components/screens/TickSelect";
import { useEngineLabel } from "@/src/ui/components/seo/engineLabel";
import { RecordLinkCell } from "../../../sites/_components/SiteCells";
import { SiteChartCard } from "../../../sites/_components/SiteChartCard";
import { SITE_SERIES_COLOURS, SiteLineChart, rivalColour } from "@/src/ui/components/charts/SiteCharts";
import { useSiteRange } from "../../../sites/_components/SiteDateRange";
import { SiteMark } from "../../../sites/_components/SiteMark";
import { SiteSees } from "../../../sites/_components/SiteSees";
import { datedRow } from "../../../sites/_components/datedRows";
import { toCsv } from "../../../sites/_components/siteFormat";
import { useSite, useSiteId } from "../../../sites/_components/useSite";
import { useSitePager } from "../../../sites/_components/useSitePagedTable";
import { sharedSiteQuery, useSiteSearch } from "../../../sites/_components/useSiteParam";
import { useSiteSortedList, type SiteSortColumns } from "../../../sites/_components/useSiteSort";

type Share = FunctionReturnType<typeof api.generativeSearch.generativeShare>;
type Cards = FunctionReturnType<typeof api.generativeSearch.generativeBusinesses>;
type Website = Share["websites"][number];
type Card = Cards["rows"][number];
type Watched = Website & { colour: string };

/** One row: a business you watch (you or a rival), or one the assistants showed as a card that you don't watch yet. */
type Row = {
  key: string;
  name: string;
  host: string | null;
  iconUrl: string | null;
  isYou: boolean;
  watched: boolean;
  share: number | null;
  move: number | null;
  /** The newest answers that showed it as a card, or null when no assistant that shows cards has answered. */
  cards: number | null;
  rating: number | null;
  map: Card["map"] | null;
  boxSearches: number;
};

/** The rivals drawn when the chart opens: the three named most. The rest are a tick away. */
const OPENING_RIVALS = 3;
const SHOW = ["watched", "new"] as const;
type Show = (typeof SHOW)[number];

const SORTS: SiteSortColumns<Row, "name" | "share" | "move" | "cards" | "rating" | "map"> = {
  name: { value: (row) => row.name, first: "asc" },
  share: { value: (row) => row.share, first: "desc" },
  move: { value: (row) => row.move, first: "desc" },
  cards: { value: (row) => row.cards, first: "desc" },
  rating: { value: (row) => row.rating, first: "desc" },
  map: { value: (row) => (row.map === "BOX" ? 2 + row.boxSearches : row.map === "BELOW" ? 1 : row.map === "OFF" ? 0 : null), first: "desc" },
};
const nameOfRow = (row: Row) => row.name;

/** A website's address as compared: lower case, without "www.". */
const bareHost = (host: string) => host.toLowerCase().replace(/^www\./, "");
/** A business's name as compared: lower case letters and digits. */
const bareName = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/**
 * Each website's share, out of 100, of the times the assistants given named any website watched, over the checks given.
 * `named[step][assistant]` is a website's count, as `generativeShare` returns it.
 */
function sharesOf(data: Share, steps: readonly number[], engines: readonly number[]): Map<string, { named: number; share: number }> {
  const named = data.lines.map((line) => steps.reduce((sum, step) => sum + engines.reduce((inner, engine) => inner + (line.named[step]?.[engine] ?? 0), 0), 0));
  const all = named.reduce((sum, value) => sum + value, 0);
  return new Map(data.lines.map((line, at) => [line.websiteId, { named: named[at], share: all === 0 ? 0 : (named[at] / all) * 100 }]));
}

/**
 * Generative Search → Businesses (docs/plans/active/generative-search-four-pages-plan-2026-11-25.md, F1; drawn as the
 * board "Businesses" on the canvas "Generative Search, four pages"): which businesses AI assistants name for your
 * questions, and how often it's you. It takes in Share of voice, with its boxes, chart and shares, and Visibility's
 * Businesses recommended, with the cards ChatGPT's app and Google AI Mode show beside an answer, each one's rating and
 * where it sits on Google's map. A row opens that business.
 */
export default function GenerativeBusinessesPage() {
  const t = useTranslations("generativeSearch.businesses");
  const tChange = useTranslations("ui.change");
  const ts = useTranslations("generativeSearch.share");
  const tc = useTranslations("generativeSearch.mentions.chart");
  const tm = useTranslations("sites.aiApps.businesses.map");
  const locale = useLocale();
  const router = useRouter();
  const params = useSearchParams();
  const siteId = useSiteId();
  const site = useSite();
  const range = useSiteRange();
  const engineLabel = useEngineLabel();
  const data = useQuery(api.generativeSearch.generativeShare, { siteId, from: range.from, to: range.to, step: range.step });
  const cards = useQuery(api.generativeSearch.generativeBusinesses, { siteId });

  const everyStep = useMemo(() => (data?.steps ?? []).map((_, at) => at), [data]);
  const everyEngine = useMemo(() => (data?.engines ?? []).map((_, at) => at), [data]);
  const all = useMemo(() => (data ? sharesOf(data, everyStep, everyEngine) : new Map<string, { named: number; share: number }>()), [data, everyStep, everyEngine]);

  // You in orange, then the rivals, the most named first, each keeping its colour on the chart.
  const watched: Watched[] = useMemo(() => {
    const websites = data?.websites ?? [];
    const you = websites.filter((entry) => entry.isYou);
    const rivals = websites.filter((entry) => !entry.isYou)
      .sort((left, right) => (all.get(right.websiteId)?.named ?? 0) - (all.get(left.websiteId)?.named ?? 0) || left.host.localeCompare(right.host));
    return [
      ...you.map((entry) => ({ ...entry, colour: SITE_SERIES_COLOURS[0] })),
      ...rivals.map((entry, at) => ({ ...entry, colour: rivalColour(at) })),
    ];
  }, [data, all]);
  const you = useMemo(() => watched.find((entry) => entry.isYou), [watched]);
  const rivals = useMemo(() => watched.filter((entry) => !entry.isYou), [watched]);
  const nameOf = (entry: Website) => entry.name ?? entry.host;

  // The dates by name, as the redone hints say them: "in October", or "from 25 August to 24 November".
  const dayName = (day: string, options: Intl.DateTimeFormatOptions) => new Date(`${day}T12:00:00Z`).toLocaleDateString(locale === "en" ? "en-GB" : locale, { ...options, timeZone: "UTC" });
  const dayWords = (day: string) => dayName(day, { day: "numeric", month: "long" });
  const when = range.period === "lastMonth" || range.period === "thisMonth"
    ? tc("inMonth", { month: dayName(range.from, { month: "long" }) })
    : tc("fromTo", { from: dayWords(range.from), to: dayWords(range.to) });
  const percent = (value: number) => `${Math.round(value)}%`;

  // The first and newest checks in the dates, for Up or down and the line under Your share.
  const steps = data?.steps ?? [];
  const twoChecks = steps.length >= 2;
  const first = useMemo(() => (twoChecks && data ? sharesOf(data, [0], everyEngine) : null), [twoChecks, data, everyEngine]);
  const newest = useMemo(() => (twoChecks && data ? sharesOf(data, [data.steps.length - 1], everyEngine) : null), [twoChecks, data, everyEngine]);
  const firstDay = steps[0]?.lastDay;
  const newestDay = steps.at(-1)?.lastDay;

  // Every business: you and your rivals with their shares, each matched to its card by address or name, then the
  // businesses shown as cards that you don't watch yet.
  const rows: Row[] = useMemo(() => {
    const cardRows = cards?.rows ?? [];
    const noCards = cards !== undefined && cards.answers === 0;
    const used = new Set<Card>();
    const cardOf = (entry: Watched) => {
      const card = cardRows.find((row) => !used.has(row) && (entry.isYou
        ? row.you
        : (row.host !== null && bareHost(row.host) === bareHost(entry.host)) || (entry.name !== null && bareName(row.name) === bareName(entry.name))));
      if (card) used.add(card);
      return card;
    };
    const mine = watched.map((entry): Row => {
      const card = cardOf(entry);
      return {
        key: entry.websiteId,
        name: nameOf(entry),
        host: entry.host,
        iconUrl: entry.iconUrl,
        isYou: entry.isYou,
        watched: true,
        share: all.get(entry.websiteId)?.share ?? 0,
        move: first && newest ? (newest.get(entry.websiteId)?.share ?? 0) - (first.get(entry.websiteId)?.share ?? 0) : null,
        cards: noCards ? null : card?.shownIn ?? 0,
        rating: card?.rating ?? null,
        map: card?.map ?? null,
        boxSearches: card?.boxSearches ?? 0,
      };
    });
    const others = cardRows.filter((row) => !used.has(row) && !row.you).map((row): Row => ({
      key: `card:${row.host ?? bareName(row.name)}`,
      name: row.name,
      host: row.host,
      iconUrl: null,
      isYou: false,
      watched: false,
      share: null,
      move: null,
      cards: row.shownIn,
      rating: row.rating,
      map: row.map,
      boxSearches: row.boxSearches,
    }));
    return [...mine, ...others];
  }, [watched, cards, all, first, newest]);

  // The four boxes, over every assistant in the dates chosen.
  const mine = rows.find((row) => row.isYou);
  const ranked = rows.filter((row) => row.watched).sort((left, right) => (right.share ?? 0) - (left.share ?? 0));
  const place = mine ? ranked.indexOf(mine) + 1 : 0;
  const shareLine = () => {
    if (!you || !first || !newest || !firstDay || !newestDay) return ts("boxes.oneCheck", { when });
    const was = first.get(you.websiteId)?.share ?? 0;
    const now = newest.get(you.websiteId)?.share ?? 0;
    const by = Math.round(now) - Math.round(was);
    // Under the number, only the move; the days it's set against go in the box's (i) (docs/design-system/components/Figure).
    const words = by === 0 ? tChange("noChange") : tChange(by > 0 ? "upFrom" : "downFrom", { figure: percent(was) });
    return <ChangeLine by={by} against={ts("boxes.against", { newest: dayWords(newestDay), first: dayWords(firstDay) })}>{words}</ChangeLine>;
  };

  // The chart: a line for you and each rival ticked, their share at each step, from the assistants ticked.
  const [rivalsTicked, setRivalsTicked] = useState<string[] | null>(null);
  const rivalsShown = useMemo(() => rivalsTicked ?? rivals.slice(0, OPENING_RIVALS).map((entry) => entry.websiteId), [rivalsTicked, rivals]);
  const [enginesTicked, setEnginesTicked] = useState<string[] | null>(null);
  const enginesShown = useMemo(() => enginesTicked ?? data?.engines ?? [], [enginesTicked, data]);
  const drawn = useMemo(() => [...(you ? [you] : []), ...rivals.filter((entry) => rivalsShown.includes(entry.websiteId))], [you, rivals, rivalsShown]);
  const chartRows = useMemo(() => {
    if (!data) return [];
    const engines = data.engines.flatMap((engine, at) => (enginesShown.includes(engine) ? [at] : []));
    return data.steps.map((step, at) => {
      const shares = sharesOf(data, [at], engines);
      return datedRow(step, Object.fromEntries(drawn.map((entry) => [entry.websiteId, Math.round(shares.get(entry.websiteId)?.share ?? 0)])));
    });
  }, [data, enginesShown, drawn]);

  // The table: every business, by share, the ones you don't watch yet after them.
  const [show, setShow] = useState<string[]>([...SHOW]);
  const [search, setSearch, settled] = useSiteSearch();
  const matches = wordStartMatcher(settled.toLowerCase());
  const matching = useMemo(() => rows.filter((row) => show.includes(row.watched ? "watched" : "new") && (!matches || matches(row.name) || (row.host !== null && matches(row.host)))), [rows, show, matches]);
  const loaded = data !== undefined && cards !== undefined;
  const { rows: sorted, tableSort } = useSiteSortedList(loaded ? matching : undefined, SORTS, { opening: "share", name: nameOfRow });
  const pager = useSitePager(sorted, { isLoading: !loaded });
  // The dates travel with the row, as a question in Mentions carries them to its page.
  const hrefOf = (row: Row) => `${generativeBusinessPath(siteId, row.host ?? row.name)}${sharedSiteQuery(params).replace(/^\?/, "&")}`;
  const moveHover = firstDay && newestDay && twoChecks ? ts("table.columns.moveHover", { first: dayWords(firstDay), newest: dayWords(newestDay) }) : ts("table.columns.moveNone");
  const mapWords = (row: Row) => {
    if (row.map === null) return "–";
    if (row.map === "BOX") return tm("box", { count: row.boxSearches });
    if (row.map === "BELOW") return tm("below");
    if (row.map === "OFF") return t("table.mapOff");
    return tm("unknown");
  };

  // What the eye reads: each assistant's answers and every website's count, over the dates chosen, in the shape
  // Visibility's Share of voice gave it (ask-hakken-every-chart-page-plan-2026-11-03.md, section 10).
  const voice = useMemo(() => (data ? data.engines.map((engine, at) => ({
    engine,
    asked: data.asked[at] ?? 0,
    lastDay: data.steps.at(-1)?.lastDay ?? null,
    sites: data.websites.map((entry) => ({ host: entry.host, isYou: entry.isYou, named: data.lines.find((line) => line.websiteId === entry.websiteId)?.named.reduce((sum, step) => sum + (step[at] ?? 0), 0) ?? 0 })),
  })) : undefined), [data]);
  // Businesses' own eye (generative-search-four-pages-plan-2026-11-25.md, F7): the share of voice, then the cards.
  const seen = useMemo(() => (voice && cards ? businessesSeen(voice, { answers: cards.answers, rows: cards.rows.map((row) => ({ name: row.name, shownIn: row.shownIn, you: row.you })) }, engineLabel) : undefined), [voice, cards, engineLabel]);

  return (
    <div className="flex flex-col gap-9">
      <PageHeader icon={<Store className="h-5 w-5 text-brand" />} title={t("title")} description={t("description")} />
      <SiteSees section="generativeSearch" screen="aiShare" eye="businesses" seen={voice && shareSees(voice)} data={seen} />

      {loaded && mine ? (
        <FigureRow>
          <Figure label={ts("boxes.share")} value={percent(mine.share ?? 0)} detail={shareLine()} />
          <Figure label={ts("boxes.place")} value={ts("boxes.placeValue", { place })} detail={ts("boxes.outOf", { count: watched.length })} />
          <Figure label={t("boxes.cardsShort")} about={t("boxes.cards")} value={cards.answers === 0 ? "–" : cards.showingYou} detail={cards.answers === 0 ? t("boxes.noCards") : t("boxes.cardsDetail", { count: cards.showingBusinesses })} />
          <Figure label={t("boxes.mapBoxShort")} about={t("boxes.mapBox")} value={cards.answers === 0 ? "–" : cards.inBoxSkipped} detail={cards.answers === 0 ? t("boxes.mapBoxNoCards") : t("boxes.mapBoxDetail", { count: cards.inBoxYou })} />
        </FigureRow>
      ) : null}

      <SiteChartCard
        title={ts("chart.title")}
        hint={ts("chart.hint", { when })}
        controls={
          <div className="flex flex-wrap items-center gap-2">
            <TickSelect label={tc("rivals")} everyWord={tc("everyRival")} changed={false} choices={rivals.map((entry) => ({ key: entry.websiteId, label: nameOf(entry) }))} ticked={rivalsShown} onChange={setRivalsTicked} />
            <TickSelect label={tc("assistants")} everyWord={tc("everyAssistant")} changed={false} choices={(data?.engines ?? []).map((engine) => ({ key: engine, label: engineLabel(engine) }))} ticked={enginesShown} onChange={setEnginesTicked} />
          </div>
        }
        exportName={`${site?.host ?? "site"}-businesses-${range.from}-to-${range.to}`}
        csv={() => toCsv(["day", ...drawn.map((entry) => entry.host)], chartRows.map((row) => [row.day, ...drawn.map((entry) => Number(row[entry.websiteId] ?? 0))]))}
        enoughData={enginesShown.length === 0 || chartRows.length > 0}
      >
        {enginesShown.length > 0 ? (
          <SiteLineChart
            sharedScale
            pointDots={false}
            data={chartRows}
            formatScale={percent}
            formatValue={(value) => percent(value)}
            // Short names in the key, solid lines and no dots, as on Mentions (Anthony, 24 November 2026).
            series={drawn.map((entry) => ({ key: entry.websiteId, name: entry.isYou ? tc("you") : nameOf(entry), colour: entry.colour }))}
          />
        ) : (
          <p className="py-16 text-center text-[13px] text-secondary">{tc("noAssistant")}</p>
        )}
      </SiteChartCard>

      <DataTable
        rows={pager.pageRows}
        rowKey={(row) => row.key}
        onRowClick={(row) => router.push(hrefOf(row))}
        rowClassName={(row) => (row.isYou ? "bg-brand/5" : "")}
        search={{ value: search, onChange: setSearch, placeholder: ts("table.search") }}
        filters={<TickSelect align="end" label={t("table.show")} everyWord={t("table.every")} choices={SHOW.map((key: Show) => ({ key, label: t(`table.kinds.${key}`) }))} ticked={show} onChange={setShow} />}
        cardHeader={<TableBar footer={pager.footer} noun="businesses" title={t("table.title")} description={t("table.description")} />}
        empty={{ icon: <Store className="h-8 w-8 text-muted/30" />, label: settled || show.length < SHOW.length ? ts("table.noMatch") : ts("table.empty") }}
        footer={pager.footer}
        sort={tableSort}
        columns={[
          {
            key: "name",
            header: ts("table.columns.business"),
            sortable: true,
            className: "w-full max-w-0 min-w-[160px]",
            cell: (row) => (
              <span className="flex min-w-0 items-center gap-2" title={row.host ?? row.name}>
                <SiteMark small host={row.host ?? row.name} owned={row.isYou} iconUrl={row.iconUrl} />
                <RecordLinkCell cut href={hrefOf(row)}>{row.name}</RecordLinkCell>
                {row.isYou ? <TagLabel>{ts("table.you")}</TagLabel> : null}
              </span>
            ),
          },
          { key: "share", header: <span title={ts("table.columns.shareHover")}>{ts("table.columns.share")}</span>, sortable: true, align: "right", className: "w-px whitespace-nowrap", cell: (row) => (row.share === null ? <span className="text-[12px] text-muted" title={t("table.notWatched")}>–</span> : <span className="font-mono text-[12px]">{percent(row.share)}</span>) },
          { key: "move", header: <span title={moveHover}>{ts("table.columns.move")}</span>, sortable: true, align: "right", className: "w-px whitespace-nowrap", cell: (row) => (row.watched ? <Change by={row.move === null ? null : Math.round(row.move)} same /> : <span className="text-[12px] text-muted">–</span>) },
          { key: "cards", header: <span title={t("table.columns.cardsHover")}>{t("table.columns.cards")}</span>, sortable: true, align: "right", className: "w-px whitespace-nowrap", cell: (row) => <span className="font-mono text-[12px]">{row.cards ?? "–"}</span> },
          { key: "rating", header: <span title={t("table.columns.ratingHover")}>{t("table.columns.rating")}</span>, sortable: true, align: "right", className: "w-px whitespace-nowrap", cell: (row) => <span className="font-mono text-[12px]">{row.rating === null ? "–" : row.rating.toFixed(1)}</span> },
          { key: "map", header: <span title={t("table.columns.mapHover")}>{t("table.columns.map")}</span>, sortable: true, className: "w-px whitespace-nowrap", cell: (row) => <span className="whitespace-nowrap text-[12px] text-secondary">{mapWords(row)}</span> },
        ]}
      />
    </div>
  );
}
