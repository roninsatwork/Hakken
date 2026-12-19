"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { useTranslations } from "next-intl";
import { FileText, Globe } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { sourcesSees } from "@/convex/utils/sees/eyeData/visibilityRadar";
import { wordStartMatcher } from "@/convex/utils/wordStarts";
import { DataTable } from "@/src/ui/components/screens/DataTable";
import { Figure, FigureRow } from "@/src/ui/components/screens/Figure";
import { MirrorBars } from "@/src/ui/components/screens/MirrorBars";
import { PageHeader } from "@/src/ui/components/screens/PageHeader";
import { TableBar } from "@/src/ui/components/screens/TableBar";
import { TagLabel } from "@/src/ui/components/screens/TagLabel";
import { TickSelect } from "@/src/ui/components/screens/TickSelect";
import { CUT_COLUMN, PageLinkCell, RecordLinkCell } from "../../../../sites/_components/SiteCells";
import { SiteChartCard } from "../../../../sites/_components/SiteChartCard";
import { SiteMark } from "../../../../sites/_components/SiteMark";
import { SiteSees } from "../../../../sites/_components/SiteSees";
import { formatMonth, formatNumber, shortHost, toCsv } from "../../../../sites/_components/siteFormat";
import { useSite, useSiteId } from "../../../../sites/_components/useSite";
import { useSitePager } from "../../../../sites/_components/useSitePagedTable";
import { useSiteSearch, useSiteTicks } from "../../../../sites/_components/useSiteParam";
import { useSiteSortedList, type SiteSortColumns } from "../../../../sites/_components/useSiteSort";
import { useBrandRadarLinks } from "../_components/BrandRadarParts";
import { pageAddress } from "@/convex/utils/urlParts";
import { SiteViewSwitch } from "@/src/app/(dashboard)/app/sites/_components/SiteViewSwitch";

type Sources = FunctionReturnType<typeof api.siteBrandRadar.radarSources>;
type Website = Sources["websites"][number];
type Kind = Website["kind"];

/** Every website is cited beside you or beside a rival, so the two choices cover them all. */
const THERE = ["missing", "there"] as const;
const thereOf = (row: Website) => (row.besideYou > 0 ? "there" : "missing");
/** The kinds the Kind menu offers, in its order. Your own website isn't one of the websites listed. */
const KINDS: Kind[] = ["WEBSITE", "REFERENCE", "NEWS", "VIDEO", "FORUM", "REVIEWS", "DIRECTORY", "RIVAL"];
const SORTS: SiteSortColumns<Website, "website" | "kind" | "times" | "you" | "rivals"> = {
  website: { value: (row) => row.host, first: "asc" },
  kind: { value: (row) => KINDS.indexOf(row.kind), first: "asc" },
  times: { value: (row) => row.times, first: "desc" },
  you: { value: (row) => row.besideYou, first: "desc" },
  rivals: { value: (row) => row.rivalsBeside, first: "desc" },
};
const hostOf = (row: Website) => row.host;
const NARROW = "w-px whitespace-nowrap";
const head = (words: string, hover: string) => <span title={hover}>{words}</span>;
/** The bars the chart draws: the websites AI cites most. */
const TOP = 8;

/**
 * Generative Search → Brand radar → Websites AI cites (brand-radar-generative-search-plan-2026-11-26.md; picked as
 * way 3, "You above the line, rivals below", `docs/plans/assets/brand-radar-three-ways/Websites3.dc.html`): the
 * websites Google's AI Overviews cite when they name you or a rival. The eight cited most, the times beside you above
 * the line and beside your rivals below it, then every website, or the pages cited most, a switch away.
 */
export default function BrandRadarWebsitesPage() {
  const t = useTranslations("generativeSearch.brandRadar.websites");
  const tk = useTranslations("generativeSearch.brandRadar.kinds");
  const router = useRouter();
  const siteId = useSiteId();
  const site = useSite();
  const links = useBrandRadarLinks(siteId);
  const data = useQuery(api.siteBrandRadar.radarSources, { siteId });
  const rivalsWatched = useQuery(api.siteBrandRadar.radarOverview, { siteId });
  const rivals = Math.max(0, (rivalsWatched?.businesses.length ?? 1) - 1);
  const month = data?.month ? formatMonth(data.month) : "";

  const websites = useMemo(() => (data?.websites ?? []).filter((row) => row.kind !== "YOURS"), [data]);
  const there = websites.filter((row) => row.besideYou > 0).length;
  const missing = websites.filter((row) => row.besideYou === 0 && row.besideRivals > 0).length;

  const [view, setView] = useState<"websites" | "pages">("websites");
  const [thereTicks, setThere] = useSiteTicks("show");
  const shown = thereTicks ?? [...THERE];
  const [kindTicks, setKinds] = useSiteTicks("kind");
  const kinds = kindTicks ?? [...KINDS];
  const [search, setSearch, settled] = useSiteSearch();
  const matches = wordStartMatcher(settled.toLowerCase());
  const rows = data ? websites.filter((row) => shown.includes(thereOf(row)) && kinds.includes(row.kind) && (!matches || matches(row.host))) : undefined;
  const { rows: sorted, tableSort } = useSiteSortedList(rows, SORTS, { opening: "times", name: hostOf });
  const pager = useSitePager(sorted, { isLoading: data === undefined });
  const pagesPager = useSitePager(data?.pages, { isLoading: data === undefined, table: "pages" });

  const top = [...websites].sort((left, right) => right.times - left.times).slice(0, TOP);
  const bars = top.map((row) => ({
    key: row.host,
    label: shortHost(row.host),
    heading: row.host,
    top: row.besideYou,
    bottom: row.besideRivals,
    readout: [{ value: formatNumber(row.besideYou), label: t("chart.besideYou") }, { value: formatNumber(row.besideRivals), label: t("chart.besideRivals") }, { value: tk(`one.${row.kind}`), label: t("columns.kind") }],
  }));
  const websiteHref = (row: { host: string; kind: Kind }) => (row.kind === "RIVAL" ? links.business(row.host) : links.website(row.host));
  const tn = useTranslations("sites.seesNames");
  // The eye reads the websites the page lists, your own left out, so its counts are the boxes' (1,408 and 351 on
  // nec.ac.uk, never 1,409 and 352). Your own times cited still reach it, from `yourTimes`.
  const seen = useMemo(() => sourcesSees(data ? { ...data, websites, seen: { says: [] } } : data, (kind) => tk(`one.${kind}`), { namingYou: tn("namingYou"), neverBesideYou: tn("neverBesideYou"), besideRivals: tn("besideRivals") }), [data, websites, tk, tn]);
  const fileBase = `${site?.host ?? "site"}-websites-ai-cites`;

  const views = (
    <SiteViewSwitch label={t("table.views")} value={view} onChange={setView} options={[{ value: "websites", label: t("table.websites") }, { value: "pages", label: t("table.pages") }]} />
  );

  return (
    <div className="flex flex-col gap-9">
      <PageHeader icon={<Globe className="h-5 w-5 text-brand" />} title={t("title")} description={t("description")} />
      <SiteSees section="generativeSearch" screen="radarSources" eye="brandRadarWebsites" seen={data?.seen} data={seen} />

      {data ? (
        <FigureRow>
          <Figure label={t("figures.cited")} value={formatNumber(websites.length)} detail={<span className="text-secondary">{month ? t("figures.citedDetail", { month }) : "–"}</span>} />
          <Figure label={t("figures.there")} value={formatNumber(there)} detail={<span className="text-secondary">{t("figures.thereDetail")}</span>} />
          <Figure label={t("figures.missingShort")} about={t("figures.missing")} value={formatNumber(missing)} detail={<span className="text-secondary">{t("figures.missingDetail")}</span>} />
          <Figure label={t("figures.yoursShort")} about={t("figures.yours")} value={formatNumber(data.yourTimes)} detail={<span className="text-secondary">{month ? t("figures.yoursDetail", { pages: data.yourPages, month }) : "–"}</span>} />
        </FigureRow>
      ) : null}

      <SiteChartCard
        dated={false}
        title={t("chart.title", { count: TOP })}
        hint={month ? t("chart.hint", { month }) : ""}
        exportName={`${fileBase}-top`}
        csv={() => toCsv([t("columns.website"), t("chart.besideYou"), t("chart.besideRivals")], top.map((row) => [row.host, row.besideYou, row.besideRivals]))}
        enoughData={top.length > 0}
      >
        <MirrorBars bars={bars} zones={[]} topLabel={t("chart.top")} bottomLabel={t("chart.bottom")} format={formatNumber} />
      </SiteChartCard>

      {view === "websites" ? (
        <DataTable
          rows={pager.pageRows}
          rowKey={hostOf}
          onRowClick={(row) => router.push(websiteHref(row))}
          search={{ value: search, onChange: setSearch, placeholder: t("table.search") }}
          filters={
            <div className="flex flex-wrap items-center gap-2">
              <TickSelect align="end" label={t("table.show")} everyWord={t("table.allWebsites")} choices={THERE.map((key) => ({ key, label: t(`table.there.${key}`) }))} ticked={shown} onChange={setThere} />
              <TickSelect align="end" label={t("columns.kind")} everyWord={t("table.everyKind")} choices={KINDS.map((kind) => ({ key: kind, label: tk(`many.${kind}`) }))} ticked={kinds} onChange={setKinds} />
              {views}
            </div>
          }
          cardHeader={<TableBar footer={pager.footer} noun="websites" title={t("table.title")} description={t("table.description")} />}
          empty={{ icon: <Globe className="h-8 w-8 text-muted/30" />, label: websites.length === 0 ? t("table.empty") : t("table.noMatch") }}
          footer={pager.footer}
          sort={tableSort}
          columns={[
            { key: "website", header: t("columns.website"), sortable: true, className: `${CUT_COLUMN.first} min-w-[160px]`, cell: (row) => <span className="flex min-w-0 items-center gap-2"><SiteMark small host={row.host} owned={false} /><RecordLinkCell cut href={websiteHref(row)}>{row.host}</RecordLinkCell></span> },
            { key: "kind", header: t("columns.kind"), sortable: true, className: NARROW, cell: (row) => <TagLabel>{tk(`one.${row.kind}`)}</TagLabel> },
            { key: "times", header: head(t("columns.cited"), t("columns.citedHover")), sortable: true, align: "right", className: NARROW, cell: (row) => <span className="font-mono text-[12px] text-foreground">{formatNumber(row.times)}</span> },
            { key: "you", header: head(t("columns.you"), t("columns.youHover")), sortable: true, align: "right", className: NARROW, cell: (row) => <span className="font-mono text-[12px] text-foreground">{formatNumber(row.besideYou)}</span> },
            { key: "rivals", header: head(t("columns.rivals"), t("columns.rivalsHover", { rivals })), sortable: true, align: "right", className: NARROW, cell: (row) => <span className="font-mono text-[12px] text-foreground">{t("columns.rivalsOf", { count: row.rivalsBeside, rivals })}</span> },
          ]}
        />
      ) : (
        <DataTable
          rows={pagesPager.pageRows}
          rowKey={(row) => row.url}
          onRowClick={(row) => router.push(links.page(row.url))}
          filters={views}
          cardHeader={<TableBar footer={pagesPager.footer} noun="pages" title={t("pages.title")} description={t("pages.description")} />}
          empty={{ icon: <FileText className="h-8 w-8 text-muted/30" />, label: t("pages.empty") }}
          footer={pagesPager.footer}
          columns={[
            { key: "page", header: t("pages.page"), className: `${CUT_COLUMN.first} min-w-[160px]`, cell: (row) => <PageLinkCell href={links.page(row.url)} page={pageAddress(row.url, row.kind === "YOURS" ? row.host : "")} /> },
            { key: "whose", header: head(t("pages.whose"), t("pages.whoseHover")), className: NARROW, cell: (row) => <TagLabel>{row.kind === "YOURS" ? tk("one.YOURS") : row.kind === "RIVAL" ? row.host : tk(`one.${row.kind}`)}</TagLabel> },
            { key: "times", header: head(t("columns.cited"), t("columns.citedHover")), align: "right", className: NARROW, cell: (row) => <span className="font-mono text-[12px] text-foreground">{formatNumber(row.times)}</span> },
            { key: "for", header: head(t("pages.for"), t("pages.forHover")), className: "w-[220px] max-w-[220px]", cell: (row) => <span className="block truncate text-[12px] text-secondary" title={row.citedFor}>{row.citedFor}</span> },
          ]}
        />
      )}
    </div>
  );
}
