"use client";

import { useMemo } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "convex/react";
import { useTranslations } from "next-intl";
import { Map as MapIcon } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { DataTable } from "@/src/ui/components/screens/DataTable";
import { PageHeader } from "@/src/ui/components/screens/PageHeader";
import { Select } from "@/src/ui/components/screens/Select";
import { StatusLabel } from "@/src/ui/components/screens/StatusLabel";
import { TickSelect } from "@/src/ui/components/screens/TickSelect";
import type { StatusTone } from "@/src/ui/components/screens/statusTone";
import { CUT_COLUMN, RecordLinkCell } from "../../../_components/SiteCells";
import { heldIcon } from "../../../_components/siteGroups";
import { MarkedHost } from "../../../_components/SiteMark";
import { TableBar } from "@/src/ui/components/screens/TableBar";
import { SiteChartCard } from "../../../_components/SiteChartCard";
import { SITE_SERIES_COLOURS, SiteScatterChart, type SiteScatterGroup } from "@/src/ui/components/charts/SiteCharts";
import { formatNumber, toCsv } from "../../../_components/siteFormat";
import { useSite, useSiteId } from "../../../_components/useSite";
import { marketMapSees } from "@/convex/utils/sees/competitors";
import { SiteSees } from "../../../_components/SiteSees";
import { marketMapRows, marketSeen } from "@/convex/utils/sees/eyeData/visibility";
import { useSiteRecordHref } from "../../../_components/siteRecordLinks";
import { useSiteParam, useSiteSearch, useSiteTicks } from "../../../_components/useSiteParam";
import { useSitePager } from "../../../_components/useSitePagedTable";
import { useSiteSortedList, type SiteSortColumns } from "../../../_components/useSiteSort";
import { ListDownload } from "../../../_components/SiteDownloads";
import { wordStartMatcher } from "@/convex/utils/wordStarts";

const ROLES = ["YOU", "RIVAL", "FOUND"] as const;
type Role = (typeof ROLES)[number];
const ROLE_TONES: Record<Role, StatusTone> = { YOU: "info", RIVAL: "warning", FOUND: "neutral" };

type Market = { host: string; keywords: number | null; traffic: number | null; sharedKeywords: number | null };

/**
 * The columns that sort (docs/plans/active/sites-table-sorting-plan.md): the
 * website A to Z, and the most keywords, visits — the order it opens on — and
 * keywords in common first.
 */
const SORTS: SiteSortColumns<Market, "website" | "keywords" | "traffic" | "shared"> = {
  website: { value: (row) => row.host, first: "asc" },
  keywords: { value: (row) => row.keywords, first: "desc" },
  traffic: { value: (row) => row.traffic, first: "desc" },
  shared: { value: (row) => row.sharedKeywords, first: "desc" },
};
const hostOf = (row: Market) => row.host;

/**
 * Competitor overview, Market map until 1 December 2026 (docs/plans/active/competitor-overview-plan-2026-12-01.md):
 * every website in this one's market by how many keywords it ranks for and the visits those bring. The site, its
 * competitors, and the websites DataForSEO found ranking for the same keywords. Every website is the same plain dot;
 * the groups part by colour (orange, blue and grey, none of them the red and green the owner cannot tell apart) and a
 * dot names itself on hover.
 *
 * Anthony, 1 December 2026: "the chart needs to be a drop down selector / the table is too busy and breaks our one row
 * per line rule - it needs a detail page". The chart's Show menu picks the competitors only or every website, and sets
 * the table too. The table is the website and four more, one line a row, the SEO terms on hover. A website found ranking
 * beside you opens its own page; a competitor its page under Side by side.
 */
export default function SiteMarketMapPage() {
  const t = useTranslations("sites.marketMap");
  const tk = useTranslations("sites.organic.kinds");
  const siteId = useSiteId();
  const site = useSite();
  const rows = useQuery(api.siteCompetitors.marketMap, { siteId });
  const [search, setSearch, term] = useSiteSearch();
  const [roleTicks, setRoles] = useSiteTicks("who");
  const roles = (roleTicks ?? ROLES).filter((entry): entry is Role => (ROLES as readonly string[]).includes(entry));
  const [everything, setEverything] = useSiteParam<"" | "1">("all", "", ["1"]);
  const router = useRouter();
  const recordHref = useSiteRecordHref(siteId);
  // A competitor the company tracks opens its comparison, a website found ranking beside you its own page, and this
  // site nothing: it is the one being compared.
  const rowHref = (row: { role: string; host: string }): string | null => {
    if (row.role === "FOUND") return recordHref({ kind: "organicCompetitor", host: row.host });
    if (row.role !== "RIVAL") return null;
    const hold = site?.rivals.find((entry) => entry.host === row.host);
    return hold ? recordHref({ kind: "rival", rivalId: hold.siteId }) : null;
  };

  // The market is the site, its competitors and the found sites judged to be
  // competitors (or not judged yet). Directories, publishers and the like —
  // Wikipedia outranks everyone — join only when asked for.
  const inMarket = (row: NonNullable<typeof rows>[number]) =>
    row.role !== "FOUND" || everything === "1" || row.kind === null || row.kind === "COMPETITOR";
  const matches = wordStartMatcher(term);
  const matching = rows?.filter((row) => inMarket(row) && (!matches || matches(row.host)) && roles.includes(row.role));
  const { rows: sorted, tableSort } = useSiteSortedList(matching, SORTS, { opening: "traffic", name: hostOf });
  const pager = useSitePager(sorted, { isLoading: rows === undefined });

  const plotted = (rows ?? []).filter((row) => inMarket(row) && row.keywords !== null && row.traffic !== null);
  // What the eye reads (ask-hakken-every-chart-page-plan-2026-11-03.md, section 10): the market as the chart draws it,
  // worked out over every website in it — the rival and the website you don't watch sharing most of your searches, and
  // the market's middle — since a long market reaches the eye cut short; then its websites, the most shared first.
  const te = useTranslations("sites.marketMap.eye");
  const seen = useMemo(() => (rows
    ? marketSeen(marketMapRows(rows, everything === "1"), { middle: te("middle"), more: te("more") })
    : undefined), [rows, everything, te]);
  const colours: Record<Role, string> = { YOU: SITE_SERIES_COLOURS[0], RIVAL: SITE_SERIES_COLOURS[1], FOUND: SITE_SERIES_COLOURS[5] };
  const groups: SiteScatterGroup[] = ROLES.map((entry) => ({
    key: entry,
    name: t(`roles.${entry}`),
    colour: colours[entry],
    points: plotted.filter((row) => row.role === entry).map((row) => ({ x: row.keywords!, y: row.traffic!, label: row.host })),
  })).filter((group) => group.points.length > 0);
  const shown = everything === "1" ? t("showEvery") : t("showCompetitors");

  return (
    <div className="flex flex-col gap-6">
      <PageHeader icon={<MapIcon className="h-5 w-5 text-brand" />} title={t("title")} description={t("description")} />
      <SiteSees screen="competitorsMap" seen={rows && marketMapSees(rows)} data={seen} />

      <SiteChartCard
        dated={false}
        title={t("chartTitle")}
        hint={t("chartHint")}
        tracked
        exportName={`${site?.host ?? "site"}-competitive-map`}
        controls={
          <div className="flex flex-wrap items-center gap-3">
            <Select chip={{ label: `${t("show")}: ${shown}` }} aria-label={t("show")} value={everything === "1" ? "every" : "competitors"} onChange={(next) => setEverything(next === "every" ? "1" : "")}>
              <option value="competitors">{t("showCompetitors")}</option>
              <option value="every">{t("showEvery")}</option>
            </Select>
          </div>
        }
        csv={() => toCsv(
          [t("columns.website"), t("columns.role"), t("columns.keywordsHint"), t("columns.trafficHint"), t("columns.sharedName")],
          plotted.map((row) => [row.host, t(`role.${row.role}`), row.keywords, row.traffic, row.sharedKeywords]),
        )}
        enoughData={plotted.length > 0}
      >
        <SiteScatterChart groups={groups} xLabel={t("axes.keywords")} yLabel={t("axes.traffic")} />
      </SiteChartCard>

      <DataTable
        rows={pager.pageRows}
        rowKey={(row) => `${row.role}:${row.host}`}
        onRowClick={(row) => { const href = rowHref(row); if (href) router.push(href); }}
        rowClickable={(row) => rowHref(row) !== null}
        search={{ value: search, onChange: setSearch, placeholder: t("searchPlaceholder") }}
        filters={
          <TickSelect
            label={t("columns.role")}
            everyWord={t("anyRole")}
            choices={ROLES.map((entry) => ({ key: entry, label: t(`roles.${entry}`) }))}
            ticked={roles}
            onChange={setRoles}
          />
        }
        cardHeader={<TableBar footer={pager.footer} noun="websites" actions={<ListDownload fileName={`${site?.host ?? "site"}-competitors`} rows={sorted} columns={[{ header: t("columns.website"), value: (row) => row.host }, { header: t("columns.role"), value: (row) => t(`role.${row.role}`) }, { header: t("columns.kind"), value: (row) => (row.kind ? tk(row.kind) : "") }, { header: t("columns.keywordsHint"), value: (row) => row.keywords }, { header: t("columns.trafficHint"), value: (row) => row.traffic }, { header: t("columns.sharedName"), value: (row) => row.sharedKeywords }, { header: t("columns.lastChecked"), value: (row) => row.day }]} />} />}
        empty={{ icon: <MapIcon className="h-8 w-8 text-muted/30" />, label: term || roles.length < ROLES.length ? t("noMatch") : t("empty") }}
        footer={pager.footer}
        sort={tableSort}
        columns={[
          {
            key: "website",
            header: t("columns.website"),
            sortable: true,
            className: `${CUT_COLUMN.first} min-w-[160px]`,
            cell: (row) => {
              const href = rowHref(row);
              const className = `text-[13px] text-foreground ${row.role === "YOU" ? "font-medium" : ""}`;
              return (
                <MarkedHost host={row.host} iconUrl={heldIcon(site?.holds, { host: row.host })} owned={row.role === "YOU" && site?.relationship === "OWNED"}>
                  {href ? <RecordLinkCell cut href={href} className={className}>{row.host}</RecordLinkCell> : <span className={`truncate ${className}`}>{row.host}</span>}
                </MarkedHost>
              );
            },
          },
          // One line a row: each role a word or two (Anthony, 1 December 2026: "breaks our one row per line rule").
          { key: "role", header: t("columns.role"), cell: (row) => <StatusLabel tone={ROLE_TONES[row.role]}>{t(`role.${row.role}`)}</StatusLabel> },
          { key: "keywords", header: <span className="whitespace-nowrap" title={t("columns.keywordsHint")}>{t("columns.keywords")}</span>, align: "right", sortable: true, cell: (row) => <span className="font-mono text-[12px] text-secondary">{formatNumber(row.keywords)}</span> },
          { key: "traffic", header: <span className="whitespace-nowrap" title={t("columns.trafficHint")}>{t("columns.traffic")}</span>, align: "right", sortable: true, cell: (row) => <span className="font-mono text-[12px] text-foreground">{formatNumber(row.traffic)}</span> },
          { key: "shared", header: <span className="whitespace-nowrap" title={t("columns.sharedHint")}>{t("columns.shared")}</span>, align: "right", sortable: true, cell: (row) => <span className="font-mono text-[12px] text-secondary">{formatNumber(row.sharedKeywords)}</span> },
        ]}
      />
    </div>
  );
}
