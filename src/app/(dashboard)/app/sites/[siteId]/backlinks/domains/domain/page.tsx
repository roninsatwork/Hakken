"use client";

import { useMemo } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "convex/react";
import { useTranslations } from "next-intl";
import { Globe, Link2 } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { DetailHeader } from "@/src/ui/components/screens/PageHeader";
import { Notice } from "@/src/ui/components/screens/Notice";
import { DataTable } from "@/src/ui/components/screens/DataTable";
import { TableBar } from "@/src/ui/components/screens/TableBar";
import { TickSelect } from "@/src/ui/components/screens/TickSelect";
import { TagLabel } from "@/src/ui/components/screens/TagLabel";
import { Select } from "@/src/ui/components/screens/Select";
import { LinkStatusLabel, PageLinkCell } from "../../../../_components/SiteCells";
import { Figure } from "@/src/ui/components/screens/Figure";
import { SiteChartCard } from "../../../../_components/SiteChartCard";
import { SITE_SERIES_COLOURS, SiteBarChart } from "@/src/ui/components/charts/SiteCharts";
import { ListDownload } from "../../../../_components/SiteDownloads";
import { formatDay, formatNumber, toCsv } from "../../../../_components/siteFormat";
import { useRecordBack, useRecordKey, useSiteRecordHref } from "../../../../_components/siteRecordLinks";
import { useSiteId } from "../../../../_components/useSite";
import { useSiteParam, useSiteSearch } from "../../../../_components/useSiteParam";
import { useSitePager } from "../../../../_components/useSitePagedTable";
import { useSiteSortedList } from "../../../../_components/useSiteSort";
import { SiteSees } from "../../../../_components/SiteSees";
import { useBacklinkStepLinks } from "../../../../_components/useBacklinkStepLinks";
import { linkingWebsiteSees } from "@/convex/utils/sees/eyeData/visibilityLinkLists";
import { pageAddress } from "@/convex/utils/urlParts";

type Status = "LIVE" | "LOST";
type Attribute = "DOFOLLOW" | "NOFOLLOW";
type By = "rank" | "backlinks";
const STATUSES: Status[] = ["LIVE", "LOST"];
const ATTRIBUTES: Attribute[] = ["DOFOLLOW", "NOFOLLOW"];

/** A backlink as the record's read answers it. */
type Link = NonNullable<ReturnType<typeof useLinkingWebsite>>["links"][number];

function useLinkingWebsite(siteId: ReturnType<typeof useSiteId>, domain: string) {
  return useQuery(api.siteLinkRecords.linkingWebsiteRecord, domain ? { siteId, domain } : "skip");
}

/** The Backlinks table's headings that sort: the page A to Z, and the newest first. */
const LINK_SORTS = {
  page: { value: (link: Link) => link.urlFrom, first: "asc" },
  firstSeen: { value: (link: Link) => link.firstSeen, first: "desc" },
} as const;
const linkName = (link: Link) => link.urlFrom;

/**
 * A page on the linking website by its path, as every screen names a page since 16 December 2026; the header names the
 * website. A copy on plain http keeps "http://" and its website, so it still shows as a row of its own.
 */
const pageLabel = (url: string, domain: string) => (/^http:\/\//i.test(url) ? `http://${pageAddress(url, "")}` : pageAddress(url, domain));

/**
 * One linking website's own screen (Backlinks › Referring domains › a website): how strong it is, how many of its
 * links and pages point here, how it stands against the other websites linking here, and each of its backlinks.
 *
 * Redrawn on 1 December 2026 (docs/plans/active/backlinks-charts-plan-2026-12-01.md; Anthony on the canvas: "i dont
 * like the two column approach", "this needs to be search and filterable like our standard tables", then "ok i think
 * we can build this now"). One column: "About this website" is one line beside its status, the backlinks are a
 * standard table, one row each, and a row opens the backlink's own page. Opened from Referring domains or any link's
 * website, never as a modal.
 */
export default function SiteLinkingWebsitePage() {
  const t = useTranslations("sites.domainRecord");
  const tr = useTranslations("sites.record");
  const tl = useTranslations("sites.linkLists");
  const tc = useTranslations("sites.linkCard");
  const siteId = useSiteId();
  const stepLinks = useBacklinkStepLinks();
  const router = useRouter();
  const recordHref = useSiteRecordHref(siteId);
  const back = useRecordBack("domain");
  const asked = useRecordKey("domain");
  const record = useLinkingWebsite(siteId, asked);
  // Every link counted, what this website's links are a share of (the eye's, visibility-16-eyes).
  const totals = useQuery(api.siteLinks.linkListTotals, { siteId });
  const tn = useTranslations("sites.seesNames");
  const ta = useTranslations("sites.backlinksAnchors");
  const [by, setBy] = useSiteParam<By>("by", "rank", ["rank", "backlinks"]);
  // The ten strongest websites linking here, by the figure the Show menu picks: what this one is set beside.
  const top = useQuery(api.siteLinkLists.listReferringDomains, { siteId, page: 1, rows: 10, status: "LIVE", sort: by });
  const [search, setSearch, term] = useSiteSearch();
  const [status, setStatus] = useSiteParam<Status | "">("status", "", STATUSES);
  const [follow, setFollow] = useSiteParam<Attribute | "">("follow", "", ATTRIBUTES);
  const shown = useMemo(() => {
    const words = term.toLowerCase();
    return record?.links.filter((link) =>
      (!words || link.urlFrom.toLowerCase().includes(words))
      && (!status || (status === "LOST" ? link.status === "LOST" : link.status !== "LOST"))
      && (!follow || (follow === "DOFOLLOW") === link.dofollow));
  }, [record?.links, term, status, follow]);
  const sorted = useSiteSortedList(shown, LINK_SORTS, { opening: "firstSeen", name: linkName, table: "links" });
  const pager = useSitePager(sorted.rows, { table: "links" });
  const oneOf = <Choice extends string>(next: string[], every: readonly Choice[]): Choice | "" =>
    next.length === 1 && every.includes(next[0] as Choice) ? (next[0] as Choice) : "";

  if (!asked) {
    return <DetailHeader back={back} icon={<Globe className="h-6 w-6 text-brand" />} title={t("missingTitle")} description={t("missingBody")} />;
  }

  const website = record?.website ?? null;
  // "About this website" as one line beside its status: when it started linking, whether it stopped, and how many of
  // its pages are nofollow or broken. The list's own day is "Last checked" at the top of the page.
  const about = website
    ? [
      t("about.firstSeen", { day: formatDay(website.firstSeen) }),
      ...(website.lostDate ? [t("about.lost", { day: formatDay(website.lostDate) })] : []),
      ...(website.nofollowPages !== null ? [t("about.nofollow", { count: website.nofollowPages })] : []),
      ...(website.brokenBacklinks !== null ? [t("about.broken", { count: website.brokenBacklinks })] : []),
    ].join(" · ")
    : null;
  // This website among the ten: in its own place when it is one of them, else in the tenth's.
  const domain = record?.domain ?? asked;
  const topRows = (top?.rows ?? []).map((row) => ({ label: row.domain, value: by === "rank" ? row.rank : row.backlinks }));
  const place = website && !topRows.some((row) => row.label === domain)
    ? [...topRows.slice(0, 9), { label: domain, value: by === "rank" ? website.rank : website.backlinks }]
    : topRows;
  const placeName = t(by === "rank" ? "place.rank" : "place.links");

  return (
    <div className="flex flex-col gap-6">
      <DetailHeader
        back={back}
        icon={<Globe className="h-6 w-6 text-brand" />}
        title={domain}
        description={t("description")}
        pills={website ? (
          <>
            <LinkStatusLabel status={website.status} />
            {about ? <TagLabel>{about}</TagLabel> : null}
          </>
        ) : undefined}
      />
      <SiteSees screen="backlinksDomain" links={stepLinks} seen={record?.seen} data={linkingWebsiteSees(record, totals, { noAnchor: ta("noAnchor"), followedHeld: tn("followedHeld"), lostHeld: tn("lostHeld") }, top?.rows)} />

      {record === undefined ? (
        <div className="h-40 animate-pulse rounded-2xl bg-sidebar/30" aria-busy="true" aria-label={tr("loading")} />
      ) : (
        <>
          {!website ? (
            <Notice>{t("notInList")}</Notice>
          ) : (
            <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
              <Figure label={t("figures.rank")} value={formatNumber(website.rank)} detail={<span className="text-muted">{t("figures.rankDetail")}</span>} />
              <Figure label={t("figures.links")} value={formatNumber(website.backlinks)} />
              <Figure label={t("figures.pages")} value={formatNumber(website.referringPages)} />
              <Figure label={t("figures.spam")} value={formatNumber(website.spamScore)} detail={<span className="text-muted">{t("figures.spamDetail")}</span>} />
            </div>
          )}

          {website ? (
            <SiteChartCard
              title={t("place.title")}
              hint={t(by === "rank" ? "place.hintRank" : "place.hintLinks")}
              exportName={`${domain}-against-other-referring-domains`}
              csv={() => toCsv(["website", placeName], place.map((row) => [row.label, row.value]))}
              enoughData={place.length > 0}
              dated={false}
              dates={t("place.caption", { day: formatDay(website.day) })}
              controls={
                <div className="flex flex-wrap items-center gap-3">
                  <Select chip={{ label: `${t("place.show")}: ${placeName}` }} aria-label={t("place.show")} value={by} onChange={(next) => setBy(next as By)}>
                    <option value="rank">{t("place.rank")}</option>
                    <option value="backlinks">{t("place.links")}</option>
                  </Select>
                </div>
              }
            >
              <SiteBarChart
                data={place}
                horizontal
                series={[{ key: "value", name: placeName, colour: SITE_SERIES_COLOURS[1] }]}
                highlight={{ colour: SITE_SERIES_COLOURS[0], rows: (row) => row.label === domain }}
                labels={(value) => formatNumber(value)}
              />
            </SiteChartCard>
          ) : null}

          <DataTable
            rows={pager.pageRows}
            rowKey={(link) => link._id}
            onRowClick={(link) => router.push(recordHref({ kind: "backlink", link: link._id }))}
            search={{ value: search, onChange: setSearch, placeholder: t("linksSearch") }}
            filters={
              <>
                <TickSelect
                  label={tl("statusFilter")}
                  everyWord={tl("liveAndLost")}
                  choices={STATUSES.map((key) => ({ key, label: tl(`statuses.${key}`) }))}
                  ticked={status ? [status] : STATUSES}
                  onChange={(next) => setStatus(oneOf(next, STATUSES))}
                />
                <TickSelect
                  label={tl("attributeFilter")}
                  everyWord={tl("anyAttribute")}
                  choices={[{ key: "DOFOLLOW", label: tl("dofollow") }, { key: "NOFOLLOW", label: tl("nofollow") }]}
                  ticked={follow ? [follow] : ATTRIBUTES}
                  onChange={(next) => setFollow(oneOf(next, ATTRIBUTES))}
                />
              </>
            }
            cardHeader={
              <TableBar
                footer={pager.footer}
                noun="backlinks"
                title={t("linksTitle")}
                of={website?.backlinks}
                actions={<ListDownload fileName={`${domain}-backlinks`} rows={sorted.rows} columns={[
                  { header: t("columns.pageHint"), value: (link) => link.urlFrom },
                  { header: t("columns.to"), value: (link) => link.pageTo || "/" },
                  { header: t("columns.status"), value: (link) => tl(`statuses.${link.status}`) },
                  { header: t("columns.firstSeen"), value: (link) => link.firstSeen },
                ]} />}
              />
            }
            empty={{ icon: <Link2 className="h-8 w-8 text-muted/30" />, label: term || status || follow ? t("linksNoMatch") : tc("none") }}
            footer={pager.footer}
            sort={sorted.tableSort}
            columns={[
              {
                key: "page",
                header: <span className="whitespace-nowrap" title={t("columns.pageHint")}>{t("columns.page")}</span>,
                sortable: true,
                className: "w-full max-w-0 min-w-[160px]",
                cell: (link) => <PageLinkCell href={recordHref({ kind: "backlink", link: link._id })} page={pageLabel(link.urlFrom, domain)} />,
              },
              // By its address since 16 December 2026, "/" for the home page, as every screen names a page: it opens the page's own
              // screen. As wide as its address up to 280 pixels, then cut: a share of the table beside the Page column's would
              // leave it none.
              {
                key: "to",
                header: <span className="whitespace-nowrap">{t("columns.to")}</span>,
                className: "max-w-[280px]",
                cell: (link) => <PageLinkCell href={recordHref({ kind: "page", page: link.pageTo || "/" })} page={link.pageTo || "/"} />,
              },
              { key: "status", header: t("columns.status"), cell: (link) => <LinkStatusLabel status={link.status} /> },
              { key: "firstSeen", header: <span className="whitespace-nowrap">{t("columns.firstSeen")}</span>, sortable: true, cell: (link) => <span className="whitespace-nowrap text-[12px] text-secondary">{formatDay(link.firstSeen)}</span> },
            ]}
          />
        </>
      )}
    </div>
  );
}
