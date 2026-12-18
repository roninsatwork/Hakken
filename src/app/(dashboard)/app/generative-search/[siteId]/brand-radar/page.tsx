"use client";

import { useMemo } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { useTranslations } from "next-intl";
import { MessageSquareQuote, Radar } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { radarSeen } from "@/convex/utils/sees/eyeData/visibility";
import { wordStartMatcher } from "@/convex/utils/wordStarts";
import { DataTable } from "@/src/ui/components/screens/DataTable";
import { Figure, FigureRow } from "@/src/ui/components/screens/Figure";
import { PageHeader } from "@/src/ui/components/screens/PageHeader";
import { TableBar } from "@/src/ui/components/screens/TableBar";
import { TickSelect } from "@/src/ui/components/screens/TickSelect";
import { CUT_COLUMN, RecordLinkCell } from "../../../sites/_components/SiteCells";
import { SiteChartCard } from "../../../sites/_components/SiteChartCard";
import { SITE_SERIES_COLOURS, SiteBarChart } from "@/src/ui/components/charts/SiteCharts";
import { SiteSees } from "../../../sites/_components/SiteSees";
import { formatMonth, formatNumber, shortHost, toCsv } from "../../../sites/_components/siteFormat";
import { useSite, useSiteId } from "../../../sites/_components/useSite";
import { useSitePager } from "../../../sites/_components/useSitePagedTable";
import { useSiteSearch, useSiteTicks } from "../../../sites/_components/useSiteParam";
import { useSiteSortedList, type SiteSortColumns } from "../../../sites/_components/useSiteSort";
import { NamedSites, TrackQuestionButton, WHO_KINDS, roundAbout, useBrandRadarLinks, whoOf, type WhoKind } from "./_components/BrandRadarParts";

type Overview = FunctionReturnType<typeof api.siteBrandRadar.radarOverview>;
type Question = Overview["questions"][number] & { who: WhoKind };

const SORTS: SiteSortColumns<Question, "question" | "searched" | "you" | "rivals"> = {
  question: { value: (row) => row.question, first: "asc" },
  searched: { value: (row) => row.volume, first: "desc" },
  you: { value: (row) => row.you, first: "asc" },
  rivals: { value: (row) => row.rivals.length, first: "desc" },
};
const questionOf = (row: Question) => row.question;
const NARROW = "w-px whitespace-nowrap";
const head = (words: string, hover: string) => <span title={hover}>{words}</span>;

/**
 * Generative Search → Brand radar → Overview (brand-radar-generative-search-plan-2026-11-26.md; drawn and picked as
 * way 1 on the canvas "Brand radar, three ways", `docs/plans/assets/brand-radar-three-ways/Main.dc.html`): how often
 * Google's AI Overviews name you and your rivals, as bars of who they name most, then every question they answered,
 * opening on those that named only your rivals. The questions are real Google searches nobody chose, read monthly.
 */
export default function BrandRadarOverviewPage() {
  const t = useTranslations("generativeSearch.brandRadar.overview");
  const tw = useTranslations("generativeSearch.mentions.table.kinds");
  const router = useRouter();
  const siteId = useSiteId();
  const site = useSite();
  const links = useBrandRadarLinks(siteId);
  const data = useQuery(api.siteBrandRadar.radarOverview, { siteId });
  const setup = useQuery(api.generativeAsk.askSetup, { siteId });
  const credits = setup?.perCheck ?? 0;
  const month = data?.month ? formatMonth(data.month) : "";

  const total = (data?.businesses ?? []).reduce((sum, row) => sum + (row.mentions ?? 0), 0);
  const ranked = [...(data?.businesses ?? [])].sort((left, right) => (right.mentions ?? 0) - (left.mentions ?? 0));
  const you = ranked.find((row) => row.you);
  // A place only once an AI Overview has named someone: with nothing read, every business is level.
  const place = you && total > 0 ? ranked.indexOf(you) + 1 : null;
  const questions = useMemo(() => (data?.questions ?? []).map((row) => ({ ...row, who: whoOf(row) })), [data]);
  const rivalsOnly = questions.filter((row) => row.who === "rivalsOnly");

  // The table opens on the questions that named only your rivals, as drawn. Every group is a tick away.
  const [shownTicks, setShown] = useSiteTicks("show");
  const shown = shownTicks ?? ["rivalsOnly"];
  const [search, setSearch, settled] = useSiteSearch();
  const matches = wordStartMatcher(settled.toLowerCase());
  const rows = data ? questions.filter((row) => shown.includes(row.who) && (!matches || matches(row.question))) : undefined;
  const { rows: sorted, tableSort } = useSiteSortedList(rows, SORTS, { opening: "searched", name: questionOf });
  const pager = useSitePager(sorted, { isLoading: data === undefined });

  const nameOf = (host: string) => (host === you?.host ? t("you") : host);
  // Short names on the axis, the whole address in the hover (`shortHost`).
  // A tracked website with no reading yet is left off, not drawn at nothing, and the hint names it.
  const notRead = ranked.filter((row) => !row.you && row.mentions === null).map((row) => row.host);
  const bars = ranked.filter((row) => row.you || row.mentions !== null).map((row) => ({ label: row.you ? t("you") : shortHost(row.host), host: row.host, mentions: row.mentions ?? 0 }));
  // What the eye reads: each business's mentions against the month before, and the questions naming rivals and not you.
  const te = useTranslations("sites.radar.eye");
  const seen = useMemo(() => (data ? radarSeen(data, { rivalsNotYou: te("rivalsNotYou") }) : undefined), [data, te]);
  const fileBase = `${site?.host ?? "site"}-brand-radar`;

  return (
    <div className="flex flex-col gap-9">
      <PageHeader icon={<Radar className="h-5 w-5 text-brand" />} title={t("title")} description={t("description")} />
      <SiteSees section="generativeSearch" screen="radarOverview" eye="brandRadar" seen={data?.seen} data={seen} />

      {data ? (
        <FigureRow>
          <Figure label={t("figures.named")} value={you?.mentions === null || !you ? "–" : formatNumber(you.mentions)} detail={<span className="text-secondary">{month ? t("figures.namedDetail", { month }) : "–"}</span>} />
          <Figure label={t("figures.share")} value={you && total > 0 ? `${Math.round(((you.mentions ?? 0) / total) * 100)}%` : "–"} detail={<span className="text-secondary">{place ? t("figures.shareDetail", { place, of: ranked.length }) : "–"}</span>} />
          <Figure label={t("figures.rivalsOnlyShort")} about={t("figures.rivalsOnly")} value={formatNumber(rivalsOnly.length)} detail={<span className="text-secondary">{rivalsOnly.length > 0 ? t("figures.rivalsOnlyDetail", { searched: formatNumber(roundAbout(rivalsOnly.reduce((sum, row) => sum + row.volume, 0))) }) : "–"}</span>} />
          <Figure label={t("figures.pagesShort")} about={t("figures.pages")} href={links.websites} value={formatNumber(you?.pagesCited ?? 0)} detail={<span className="text-secondary">{t("figures.pagesDetail", { count: data.yourCitedAnswers })}</span>} />
        </FigureRow>
      ) : null}

      <SiteChartCard
        dated={false}
        title={t("chart.title")}
        hint={month ? t("chart.hint", { month }) : ""}
        radar={{ notRead, nextDay: data?.nextDay ?? null }}
        exportName={`${fileBase}-who-it-names`}
        csv={() => toCsv([t("chart.business"), t("chart.named")], ranked.map((row) => [row.host, row.mentions]))}
        enoughData={ranked.some((row) => (row.mentions ?? 0) > 0)}
      >
        <SiteBarChart
          horizontal
          height={bars.length * 40 + 40}
          data={bars}
          series={[{ key: "mentions", name: t("chart.named"), colour: SITE_SERIES_COLOURS[1] }]}
          highlight={{ colour: SITE_SERIES_COLOURS[0], rows: (row) => row.host === you?.host }}
          formatValue={(value) => formatNumber(value)}
          updateKey={false}
        />
      </SiteChartCard>

      <DataTable
        rows={pager.pageRows}
        rowKey={questionOf}
        onRowClick={(row) => router.push(links.question(row.question))}
        search={{ value: search, onChange: setSearch, placeholder: t("table.search") }}
        filters={<TickSelect align="end" label={t("table.show")} everyWord={t("table.allQuestions")} choices={WHO_KINDS.map((kind) => ({ key: kind, label: tw(kind) }))} ticked={shown} onChange={setShown} />}
        cardHeader={<TableBar footer={pager.footer} noun="questions" title={t("table.title")} description={t("table.description", { credits })} />}
        empty={{ icon: <MessageSquareQuote className="h-8 w-8 text-muted/30" />, label: data && data.questions.length === 0 ? t("table.empty") : t("table.noMatch") }}
        footer={pager.footer}
        sort={tableSort}
        columns={[
          { key: "question", header: t("columns.question"), sortable: true, className: `${CUT_COLUMN.first} min-w-[160px]`, cell: (row) => <RecordLinkCell cut href={links.question(row.question)}>{row.question}</RecordLinkCell> },
          { key: "searched", header: head(t("columns.searched"), t("columns.searchedHover", { place: site?.placeLabel ?? "" })), sortable: true, align: "right", className: NARROW, cell: (row) => <span className="font-mono text-[12px] text-foreground">{formatNumber(row.volume)}</span> },
          { key: "you", header: head(t("columns.you"), t("columns.youHover")), sortable: true, align: "right", className: NARROW, cell: (row) => <span className="font-mono text-[12px] text-foreground">{row.you === null ? "–" : t("place", { place: row.you })}</span> },
          { key: "rivals", header: head(t("columns.rivals"), t("columns.rivalsHover")), sortable: true, className: NARROW, cell: (row) => <NamedSites hosts={row.rivals} own={you?.host ?? ""} most={4} nameOf={nameOf} /> },
          { key: "track", header: <span className="sr-only">{t("columns.track")}</span>, className: NARROW, cell: (row) => <TrackQuestionButton siteId={siteId} question={row.question} tracked={row.tracked} credits={credits} /> },
        ]}
      />
    </div>
  );
}
