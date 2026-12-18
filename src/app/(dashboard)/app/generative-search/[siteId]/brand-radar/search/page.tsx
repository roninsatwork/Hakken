"use client";

import { useSearchParams } from "next/navigation";
import { useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { useTranslations } from "next-intl";
import { Search as SearchIcon } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { searchSeen } from "@/convex/utils/sees/eyeData/brandRadar";
import { pageAddress } from "@/convex/utils/urlParts";
import HakkenEmptyState from "@/src/ui/components/feedback/HakkenEmptyState";
import { DataTable } from "@/src/ui/components/screens/DataTable";
import { Figure, FigureRow } from "@/src/ui/components/screens/Figure";
import { DetailHeader } from "@/src/ui/components/screens/PageHeader";
import { SettingsCard } from "@/src/ui/components/screens/SettingsCard";
import { StatusLabel } from "@/src/ui/components/screens/StatusLabel";
import { TableBar } from "@/src/ui/components/screens/TableBar";
import { CUT_COLUMN, ExternalUrlCell } from "../../../../sites/_components/SiteCells";
import { SiteMark, SiteNames } from "../../../../sites/_components/SiteMark";
import { SiteSees } from "../../../../sites/_components/SiteSees";
import { VisitLink } from "../../../../sites/_components/VisitLink";
import { formatDay, formatNumber } from "../../../../sites/_components/siteFormat";
import { useSite, useSiteId } from "../../../../sites/_components/useSite";
import { useSitePager } from "../../../../sites/_components/useSitePagedTable";
import { useSiteSortedList, type SiteSortColumns } from "../../../../sites/_components/useSiteSort";
import { useBrandRadarLinks } from "../_components/BrandRadarParts";

type Search = FunctionReturnType<typeof api.siteBrandRadarRecords.searchDetail>;
type Result = Search["results"][number];

const SORTS: SiteSortColumns<Result, "website" | "place"> = {
  website: { value: (row) => row.domain, first: "asc" },
  place: { value: (row) => row.position, first: "asc" },
};
const NARROW = "w-px whitespace-nowrap";
const head = (words: string, hover: string) => <span title={hover}>{words}</span>;

/**
 * Generative Search → Brand radar → one of your searches (brand-radar-generative-search-plan-2026-11-26.md; picked as
 * way 2, "The results page", `docs/plans/assets/brand-radar-three-ways/Search2.dc.html`): the results page as Google
 * drew it at the newest check, the AI Overview's websites at the top, then Google's results, with you lit.
 */
export default function BrandRadarSearchPage() {
  const t = useTranslations("generativeSearch.brandRadar.search");
  const params = useSearchParams();
  const asked = params.get("keyword") ?? "";
  const siteId = useSiteId();
  const site = useSite();
  const links = useBrandRadarLinks(siteId);
  const data = useQuery(api.siteBrandRadarRecords.searchDetail, asked ? { siteId, keyword: asked } : "skip");
  const { rows: sorted, tableSort } = useSiteSortedList(data?.results, SORTS, { opening: "place", name: (row) => row.domain });
  const pager = useSitePager(sorted, { isLoading: data === undefined });
  const back = { label: t("back"), href: links.gaps };

  if (!asked || (data && !data.found)) {
    return (
      <>
        <DetailHeader back={back} icon={<SearchIcon className="h-6 w-6 text-brand" />} title={asked || t("notFoundTitle")} />
        <HakkenEmptyState icon={SearchIcon} title={t("notFoundTitle")} description={t("notFoundDescription")} />
      </>
    );
  }

  const own = site?.host ?? "";
  const day = data?.checked ? formatDay(data.checked) : "";
  const dayBefore = data?.checkedBefore ? formatDay(data.checkedBefore) : "";
  const citesYou = Boolean(data?.cites.includes(own));
  const citedBefore = Boolean(data?.citedBefore.includes(own));
  const others = (data?.cites ?? []).filter((host) => host !== own);
  const rival = (data?.cites ?? []).find((host) => data?.rivals.some((watched) => host === watched || host.endsWith(`.${watched}`)));
  const cited = new Set(data?.cites ?? []);
  const inResults = (data?.results ?? []).filter((row) => cited.has(row.domain) && !row.isYou);
  const place = (value: number | null) => (value === null ? t("notIn") : t("place", { place: value }));
  const said = !data ? undefined : [
    !data.overview ? t("about.noBox")
      : citesYou ? t("about.citesYou", { count: others.length })
      : data.place === null ? t("about.notIn", { count: others.length })
      : t("about.citesOthers", { place: data.place, count: others.length }),
    !citesYou && rival ? t("about.rival", { rival }) : null,
    day ? t("about.checked", { day }) : null,
  ].filter(Boolean).join(" ");

  return (
    <>
      <DetailHeader
        back={back}
        icon={<SearchIcon className="h-6 w-6 text-brand" />}
        title={data?.keyword ?? asked}
        description={said}
        action={<VisitLink icon href={`https://www.google.com/search?q=${encodeURIComponent(data?.keyword ?? asked)}`}>{t("open")}</VisitLink>}
      />
      {/* The eye reads totals over every result: it keeps only a list's first rows (`eyeData/brandRadar.ts`). */}
      <SiteSees section="generativeSearch" screen="keywordRecord" eye="brandRadarSearch" seen={null} data={searchSeen(data)} />

      {data ? (
        <FigureRow>
          <Figure
            label={t("figures.place")}
            value={place(data.place)}
            detail={<span className="text-secondary">{dayBefore ? t(data.placeBefore === data.place ? "figures.placeSame" : "figures.placeBefore", { place: place(data.placeBefore), day: dayBefore }) : t("figures.firstCheck")}</span>}
          />
          <Figure
            named
            label={t("figures.citesYou")}
            value={citesYou ? t("yes") : t("no")}
            detail={<span className="text-secondary">{!dayBefore ? "–" : citesYou ? t(citedBefore ? "figures.citedToo" : "figures.newSince", { day: dayBefore }) : t(citedBefore ? "figures.citedThen" : "figures.notEither", { day: dayBefore })}</span>}
          />
          <Figure label={t("figures.searchedShort")} about={t("figures.searched")} value={data.volume === null ? "–" : formatNumber(data.volume)} detail={<span className="text-secondary">{t("figures.searchedDetail", { place: site?.placeLabel ?? "" })}</span>} />
          <Figure
            named
            label={t("figures.rivalShort")} about={t("figures.rival")}
            value={rival ?? t("figures.noRival")}
            detail={<span className="text-secondary">{!rival ? t("figures.noRivalDetail") : !dayBefore ? "–" : t(data.citedBefore.includes(rival) ? "figures.citedToo" : "figures.newSince", { day: dayBefore })}</span>}
          />
        </FigureRow>
      ) : null}

      {data?.overview ? (
        <SettingsCard title={t("box.title")}>
          <SiteNames hosts={data.cites} own={own} />
          <span className="text-[12px] text-secondary">
            {inResults.length === 0
              ? t("box.noneBelow", { count: data.cites.length })
              : t("box.below", { count: data.cites.length, below: inResults.length, places: inResults.map((row) => t("place", { place: row.position })).join(", ") })}
          </span>
        </SettingsCard>
      ) : null}

      <DataTable
        rows={pager.pageRows}
        rowKey={(row) => `${row.position}-${row.domain}`}
        rowClassName={(row) => (row.isYou ? "bg-brand/5" : "")}
        cardHeader={<TableBar footer={pager.footer} noun="results" title={data?.overview ? t("table.titleAfter") : t("table.title")} description={day ? t("table.description", { day }) : undefined} />}
        empty={{ icon: <SearchIcon className="h-8 w-8 text-muted/30" />, label: t("table.empty") }}
        footer={pager.footer}
        sort={tableSort}
        columns={[
          { key: "website", header: t("columns.website"), sortable: true, className: `${CUT_COLUMN.first} min-w-[160px]`, cell: (row) => <span className="flex min-w-0 items-center gap-2"><SiteMark small host={row.domain} owned={row.isYou} /><span className="truncate text-[13px] text-foreground" title={row.domain}>{row.isYou ? t("columns.you", { host: row.domain }) : row.domain}</span></span> },
          { key: "place", header: t("columns.place"), sortable: true, align: "right", className: NARROW, cell: (row) => <span className="font-mono text-[12px] text-foreground">{t("place", { place: row.position })}</span> },
          // By its address since 16 December 2026, as every screen names a page: the path on yours, the website too on
          // any other, opening the page itself. Brand radar's own page is only for a page AI cites, and most results aren't.
          { key: "page", header: t("columns.page"), className: "w-[360px] max-w-[360px]", cell: (row) => (row.url ? <ExternalUrlCell url={row.url} label={pageAddress(row.url, own)} cut /> : <span className="text-[12px] text-secondary">–</span>) },
          { key: "cited", header: head(t("columns.cited"), t("columns.citedHover")), className: NARROW, cell: (row) => (cited.has(row.domain) ? <StatusLabel tone="success">{t("columns.citedYes")}</StatusLabel> : <span className="text-[12px] text-muted">–</span>) },
        ]}
      />
    </>
  );
}
