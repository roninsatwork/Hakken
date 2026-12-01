"use client";

import { useRouter } from "next/navigation";
import { useMemo } from "react";
import { useQuery } from "convex/react";
import { useTranslations } from "next-intl";
import { Store } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { Change } from "@/src/ui/components/screens/Change";
import { DataTable } from "@/src/ui/components/screens/DataTable";
import { Figure, FigureRow } from "@/src/ui/components/screens/Figure";
import { Notice } from "@/src/ui/components/screens/Notice";
import { PageHeader } from "@/src/ui/components/screens/PageHeader";
import { Select } from "@/src/ui/components/screens/Select";
import { StatusLabel } from "@/src/ui/components/screens/StatusLabel";
import { TableBar } from "@/src/ui/components/screens/TableBar";
import { wordStartMatcher } from "@/convex/utils/wordStarts";
import { CUT_COLUMN, RecordLinkCell } from "../../_components/SiteCells";
import { VisitLink } from "../../_components/VisitLink";
import { ListDownload } from "../../_components/SiteDownloads";
import { YearChart } from "../../_components/YearChart";
import { useSiteDrafts } from "../../_components/useSiteDrafts";
import { useSiteId, useSite } from "../../_components/useSite";
import { SiteSees } from "../../_components/SiteSees";
import { profileSees } from "@/convex/utils/sees/eyeData/visibilityLocal";
import { businessRecord, useSiteListHref, useSiteRecordHref } from "../../_components/siteRecordLinks";
import { useSitePager } from "../../_components/useSitePagedTable";
import { useSiteParam, useSiteSearch } from "../../_components/useSiteParam";
import { useSiteSortedList, type SiteSortColumns } from "../../_components/useSiteSort";
import { CitationsLink, FigureCell, LocalSetupNotice, OfficeSwitch, ratingText, useOfficeId, useOfficeName } from "./_components/LocalParts";
import { useDetailWords, type DetailRow } from "./_components/profileDetails";

type Also = {
  key: string;
  listingId: string | null;
  name: string;
  websiteHost: string | null;
  rating: number | null;
  reviews: number | null;
  photos: number | null;
  mapBox: number;
  you: boolean;
};

const VIEWS = ["profile", "fixes", "also"] as const;
type View = (typeof VIEWS)[number];

const DETAIL_SORTS: SiteSortColumns<DetailRow, "detail"> = { detail: { value: () => null, first: "asc" } };
const ALSO_SORTS: SiteSortColumns<Also, "business" | "rating" | "reviews" | "photos" | "pack"> = {
  business: { value: (row) => row.name, first: "asc" },
  rating: { value: (row) => row.rating, first: "desc" },
  reviews: { value: (row) => row.reviews, first: "desc" },
  photos: { value: (row) => row.photos, first: "desc" },
  pack: { value: (row) => row.mapBox, first: "desc" },
};
const nameOf = (row: { name: string }) => row.name;
const detailOrder = () => "";

/**
 * Visibility → Local → Google Business Profile (docs/plans/active/local-redo-plan-2026-12-01.md; Business profile until
 * then): one office's profile as people see it on Google. Its four boxes, each beside the competitors tracked near it;
 * a 12-month chart of its rating, photos and local pack beside theirs; then one table, a Show drop-down picking Your
 * profile (each detail Google shows, checked against the competitors), Fixes for you (the drafts written for its
 * profiles, which used to head the page) or People also look at. Reviews and Review sentiment stay on the Reviews pages
 * (reviews-redo-plan-2026-12-01.md, decision 2).
 */
export default function GoogleBusinessProfilePage() {
  const t = useTranslations("sites.local.profile");
  const tn = useTranslations("sites.seesNames");
  const siteId = useSiteId();
  const router = useRouter();
  const recordHref = useSiteRecordHref(siteId);
  const listHref = useSiteListHref(siteId);
  const site = useSite();
  const drafts = useSiteDrafts(siteId, "LOCAL", site?.host ?? "site");
  const tDrafts = useTranslations("sites.drafts");
  const officeId = useOfficeId();
  const officeName = useOfficeName();
  const data = useQuery(api.siteLocalProfile.businessProfile, { siteId, ...(officeId ? { officeId } : {}) });
  // The chart's months are a read of their own, so the page reads within its budget (as Reviews' competitor months).
  const chart = useQuery(api.siteLocalProfile.profileMonths, { siteId, ...(officeId ? { officeId } : {}) });
  const detailWords = useDetailWords();
  const office = data?.office ?? null;
  const [view, setView] = useSiteParam<View>("show", "profile", VIEWS);
  const [search, setSearch, term] = useSiteSearch();
  const matches = wordStartMatcher(term);

  const details = useMemo(() => office?.details.filter((row) => !matches || matches(detailWords(row).detail)), [office, matches, detailWords]);
  const detailsSorted = useSiteSortedList(details, DETAIL_SORTS, { opening: "detail", name: detailOrder, table: "details" });
  const detailsPager = useSitePager(detailsSorted.rows, { isLoading: data === undefined, table: "details" });
  const also = (office?.alsoLookAt as Also[] | undefined)?.filter((row) => !row.you && (!matches || matches(row.name, row.websiteHost)));
  const alsoSorted = useSiteSortedList(also, ALSO_SORTS, { opening: "pack", name: nameOf, table: "also" });
  const alsoPager = useSitePager(alsoSorted.rows, { isLoading: data === undefined, table: "also" });

  const fileBase = `${site?.host ?? "site"}-google-business-profile`;
  const youName = office ? officeName({ name: office.row.name, town: office.row.town }) : "";
  const lines = chart?.lines ?? [];
  const months = lines[0]?.months.map((entry) => entry.month) ?? [];
  const valueAt = (key: string, month: string, measure: string) => {
    const point = lines.find((line) => line.key === key)?.months.find((entry) => entry.month === month) as Record<string, number | null> | undefined;
    return point?.[measure] ?? null;
  };
  const youKey = lines.find((line) => line.you)?.key ?? "";
  const head = (key: string) => <span className="whitespace-nowrap" title={t(`columns.${key}Hint`)}>{t(`columns.${key}`)}</span>;
  const views = (
    <Select chip={{ label: `${t("show")}: ${t(`views.${view}`)}` }} aria-label={t("show")} value={view} onChange={(next) => setView(next as View)}>
      {VIEWS.filter((entry) => entry !== "fixes" || drafts.shown).map((entry) => <option key={entry} value={entry}>{t(`views.${entry}`)}</option>)}
    </Select>
  );
  const searchBox = { value: search, onChange: setSearch, placeholder: t(`searchPlaceholder.${view}`) };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        icon={<Store className="h-6 w-6 text-brand" />}
        title={t("title")}
        description={t("description")}
        action={data ? (
          <div className="flex flex-wrap items-center gap-3">
            <OfficeSwitch offices={data.offices} open={office?.row.listingId ?? null} profile />
            <CitationsLink />
            {office ? <VisitLink href={office.row.url}>{t("openOnGoogle")}</VisitLink> : null}
          </div>
        ) : undefined}
      />
      <SiteSees screen="localProfile" seen={data?.seen} data={profileSees(data ? { ...data, lines: chart?.lines } : data, (detail) => t(`details.names.${detail}`), { searchesChecked: tn("searchesChecked"), rivalsAverage: tn("rivalsAverage"), reviewsAnswered: tn("reviewsAnswered"), detailsToFix: tn("detailsToFix") })} />
      {data && !office ? <LocalSetupNotice siteId={siteId} reason="noOffice" /> : null}

      {office ? (
        <>
          <FigureRow>
            <Figure label={t("figures.rating")} value={ratingText(office.row.rating)} detail={<span className="text-secondary">{office.figures.rivalsRating === null ? t("figures.noRivals") : t("figures.rivalsAverage", { value: ratingText(office.figures.rivalsRating) })}</span>} />
            <Figure
              label={t("figures.reviews")}
              href={listHref("reviews", { office: office.row.listingId })}
              value={office.row.reviews ?? "–"}
              detail={office.figures.reviewsGained === null ? <span className="text-secondary">{t("figures.reviewsNoWeeks")}</span> : office.figures.reviewsGained === 0 ? <span className="text-secondary">{t("figures.reviewsNone")}</span> : <><Change by={office.figures.reviewsGained} arrow={office.figures.reviewsGained >= 0 ? "up" : "down"} /> <span className="text-secondary">{t("figures.inThirtyDays")}</span></>}
            />
            <Figure
              label={t("figures.localPack")}
              href={listHref("local/maps", { office: office.row.listingId })}
              emphasis
              value={t("figures.of", { count: office.figures.mapBox.inBox, of: office.figures.mapBox.of })}
              detail={<span className="text-secondary">{t("figures.localPackDetail")}</span>}
            />
            <Figure label={t("figures.photos")} value={office.row.photos ?? "–"} detail={<span className="text-secondary">{office.figures.rivalsPhotos === null ? "–" : t("figures.rivalsAverage", { value: office.figures.rivalsPhotos })}</span>} />
          </FigureRow>

          {lines.length > 0 ? (
            <YearChart
              dated={false}
              businesses
              title={t("chartTitle")}
              exportName={fileBase}
              host={youName}
              months={months}
              measures={[{ key: "rating", name: t("measures.rating") }, { key: "photos", name: t("measures.photos") }, { key: "inPack", name: t("measures.inPack") }]}
              opening={["rating"]}
              openingLines="tracked"
              own={(month, measure) => valueAt(youKey, month, measure)}
              tracked={{ websites: lines.map((line) => ({ key: line.key, name: line.name, isYou: line.you })), measures: ["rating", "photos", "inPack"], value: valueAt }}
            />
          ) : null}

          {view === "fixes" && drafts.shown ? (
            <>
              <DataTable
                rows={drafts.pager.pageRows}
                rowKey={(row) => row.draftId}
                onRowClick={(row) => router.push(drafts.href(row.draftId))}
                search={drafts.search}
                filters={<>{views}{drafts.filters}</>}
                cardHeader={<TableBar footer={drafts.pager.footer} noun="results" actions={drafts.download} />}
                empty={drafts.empty}
                footer={drafts.pager.footer}
                // One line a row: each fix's reason is on its own page.
                columns={drafts.columns.filter((column) => column.key !== "why")}
              />
              {/* Until Google approves Hakken's Business Profile access, an approved fix is copied to paste (I31). */}
              <Notice>{tDrafts("googleAccess")}</Notice>
            </>
          ) : view === "also" ? (
            <DataTable
              rows={alsoPager.pageRows}
              rowKey={(row) => row.key}
              rowClickable={(row) => Boolean(businessRecord({ host: row.websiteHost, listingId: row.listingId }))}
              onRowClick={(row) => router.push(recordHref(businessRecord({ host: row.websiteHost, listingId: row.listingId })!))}
              search={searchBox}
              filters={views}
              cardHeader={<TableBar footer={alsoPager.footer} noun="businesses" actions={<ListDownload fileName={`${fileBase}-also`} rows={alsoSorted.rows ?? []} columns={[{ header: t("columns.business"), value: (row) => row.name }, { header: t("columns.rating"), value: (row) => row.rating }, { header: t("columns.reviews"), value: (row) => row.reviews }, { header: t("columns.photos"), value: (row) => row.photos }, { header: t("columns.pack"), value: (row) => row.mapBox }]} />} />}
              empty={{ icon: <Store className="h-8 w-8 text-muted/30" />, label: term ? t("noMatch") : t("alsoEmpty") }}
              footer={alsoPager.footer}
              sort={alsoSorted.tableSort}
              columns={[
                { key: "business", header: t("columns.business"), sortable: true, className: `${CUT_COLUMN.first} min-w-[160px]`, cell: (row) => <RecordLinkCell cut href={businessRecord({ host: row.websiteHost, listingId: row.listingId }) ? recordHref(businessRecord({ host: row.websiteHost, listingId: row.listingId })!) : "#"} className="text-[13px] text-foreground">{row.name}</RecordLinkCell> },
                { key: "rating", header: head("rating"), align: "right", sortable: true, cell: (row) => <FigureCell value={row.rating} text={ratingText(row.rating)} /> },
                { key: "reviews", header: t("columns.reviews"), align: "right", sortable: true, cell: (row) => <FigureCell value={row.reviews} /> },
                { key: "photos", header: t("columns.photos"), align: "right", sortable: true, cell: (row) => <FigureCell value={row.photos} /> },
                { key: "pack", header: head("pack"), align: "right", sortable: true, cell: (row) => <FigureCell value={row.mapBox > 0 ? row.mapBox : null} /> },
              ]}
            />
          ) : (
            <DataTable
              rows={detailsPager.pageRows}
              rowKey={(row) => row.detail}
              search={searchBox}
              filters={views}
              cardHeader={<TableBar footer={detailsPager.footer} noun="details" actions={<ListDownload fileName={`${fileBase}-details`} rows={office.details} columns={[{ header: t("columns.detail"), value: (row) => detailWords(row).detail }, { header: t("columns.shows"), value: (row) => detailWords(row).shows }, { header: t("columns.check"), value: (row) => detailWords(row).check }]} />} />}
              empty={{ icon: <Store className="h-8 w-8 text-muted/30" />, label: term ? t("noMatch") : t("details.empty") }}
              footer={detailsPager.footer}
              sort={detailsSorted.tableSort}
              columns={[
                { key: "detail", header: t("columns.detail"), className: "min-w-[160px]", cell: (row) => <span className="block truncate whitespace-nowrap text-[13px] text-foreground">{detailWords(row).detail}</span> },
                { key: "shows", header: t("columns.shows"), className: CUT_COLUMN.first, cell: (row) => <span className="block truncate text-[12px] text-secondary" title={detailWords(row).shows}>{detailWords(row).shows}</span> },
                { key: "check", header: t("columns.check"), cell: (row) => <span className="whitespace-nowrap"><StatusLabel tone={row.verdict === "GOOD" ? "success" : row.verdict === "FIX" ? "warning" : "neutral"}>{detailWords(row).check}</StatusLabel></span> },
              ]}
            />
          )}
        </>
      ) : null}
    </div>
  );
}
