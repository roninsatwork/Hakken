"use client";

import { useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useMutation, useQuery } from "convex/react";
import { useTranslations } from "next-intl";
import { Link2, Search, Store, Trash2 } from "lucide-react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { DataTable } from "@/src/ui/components/screens/DataTable";
import { Notice } from "@/src/ui/components/screens/Notice";
import { DetailHeader, PagePrimaryAction } from "@/src/ui/components/screens/PageHeader";
import { Field } from "@/src/ui/components/screens/Field";
import { FieldHint, SettingsCard } from "@/src/ui/components/screens/SettingsCard";
import { RowActions, RowIconButton } from "@/src/ui/components/screens/Table";
import { Select } from "@/src/ui/components/screens/Select";
import { StatusLabel } from "@/src/ui/components/screens/StatusLabel";
import { TableBar } from "@/src/ui/components/screens/TableBar";
import { TagLabel } from "@/src/ui/components/screens/TagLabel";
import { Button } from "@/src/ui/components/screens/Button";
import { useAdminAction } from "@/src/hooks/useAdminAction";
import { wordStartMatcher } from "@/convex/utils/wordStarts";
import { CUT_COLUMN, RecordLinkCell } from "../../../_components/SiteCells";
import { formatDay } from "../../../_components/siteFormat";
import { businessRecord, useSiteRecordHref } from "../../../_components/siteRecordLinks";
import { useSiteId } from "../../../_components/useSite";
import { useSitePager } from "../../../_components/useSitePagedTable";
import { sharedSiteQuery, useSiteParam, useSiteSearch } from "../../../_components/useSiteParam";
import { useSiteSortedList, type SiteSortColumns } from "../../../_components/useSiteSort";
import { FigureCell, LocalSetupNotice, ratingText, useOfficeName } from "../_components/LocalParts";

type Source = "GOOGLE" | "TRUSTPILOT" | "TRIPADVISOR";
const SOURCES: readonly Source[] = ["GOOGLE", "TRUSTPILOT", "TRIPADVISOR"];
const VIEWS = ["offices", "competitors", "found"] as const;
type View = (typeof VIEWS)[number];

type ListingRow = {
  listingId: Id<"listings">;
  source: Source;
  name: string;
  address: string | null;
  town: string | null;
  category: string | null;
  websiteHost: string | null;
  rating: number | null;
  reviews: number | null;
  url: string;
};
type Office = ListingRow & { linkedAt: number };
type Rival = { key: string; name: string; websiteHost: string | null; against: string | null; rating: number | null; reviews: number | null; listings: Array<Id<"listings">> };
type Found = ListingRow & { linkedAs: "OWN" | "RIVAL" | null };

const OFFICE_SORTS: SiteSortColumns<Office, "office" | "where" | "reviews" | "rating" | "added"> = {
  office: { value: (row) => row.town ?? row.name, first: "asc" },
  where: { value: (row) => row.source, first: "asc" },
  reviews: { value: (row) => row.reviews, first: "desc" },
  rating: { value: (row) => row.rating, first: "desc" },
  added: { value: (row) => row.linkedAt, first: "desc" },
};
const RIVAL_SORTS: SiteSortColumns<Rival, "business" | "office" | "reviews" | "rating"> = {
  business: { value: (row) => row.name, first: "asc" },
  office: { value: (row) => row.against, first: "asc" },
  reviews: { value: (row) => row.reviews, first: "desc" },
  rating: { value: (row) => row.rating, first: "desc" },
};
const FOUND_SORTS: SiteSortColumns<Found, "business" | "category" | "rating" | "reviews"> = {
  business: { value: (row) => row.name, first: "asc" },
  category: { value: (row) => row.category, first: "asc" },
  rating: { value: (row) => row.rating, first: "desc" },
  reviews: { value: (row) => row.reviews, first: "desc" },
};
const nameOf = (row: { name: string }) => row.name;

/**
 * Visibility → Local → Citations (docs/plans/active/local-redo-plan-2026-12-01.md, L5; Your listings until then): where
 * a company sets up Local. Its own profiles, one for each office, finding one by name, and the competitors it tracks.
 * A setup page, so it left the menu and has no eye: Google Business Profile and Local competitors link to it. One table,
 * its Show drop-down picking Your offices, Competitors you track or Found on Google. Find buys one search; nothing else
 * is bought here.
 */
export default function CitationsPage() {
  const t = useTranslations("sites.local.listings");
  const tl = useTranslations("sites.local");
  const siteId = useSiteId();
  const router = useRouter();
  const params = useSearchParams();
  const recordHref = useSiteRecordHref(siteId);
  const officeName = useOfficeName();
  const data = useQuery(api.siteLocalListings.localListings, { siteId });
  const find = useMutation(api.siteLocalListings.findListing);
  const link = useMutation(api.siteLocalListings.linkListing);
  const unlink = useMutation(api.siteLocalListings.unlinkListing);
  const action = useAdminAction({ scope: "site-local-listings" });
  const [source, setSource] = useState<Source>("GOOGLE");
  const [typed, setTyped] = useState("");
  const [view, setView] = useSiteParam<View>("show", "offices", VIEWS);
  const [search, setSearch, term] = useSiteSearch();
  const matches = wordStartMatcher(term);

  const offices = (data?.offices as Office[] | undefined)?.filter((row) => !matches || matches(row.name, row.town));
  const rivals = useMemo<Rival[] | undefined>(() => {
    if (!data) return undefined;
    // One row a competitor: its Google profile and its pages elsewhere, joined by the website they name.
    const groups = new Map<string, Rival>();
    for (const row of data.rivals) {
      const key = row.websiteHost ?? `${row.source}:${row.listingId}`;
      const held = groups.get(key);
      if (held) {
        held.listings.push(row.listingId);
        if (row.source === "GOOGLE") Object.assign(held, { name: row.name, rating: row.rating, reviews: row.reviews });
        continue;
      }
      groups.set(key, {
        key,
        name: row.name,
        websiteHost: row.websiteHost,
        against: row.againstTown ? tl("officeOf", { town: row.againstTown }) : row.againstName,
        rating: row.rating,
        reviews: row.reviews,
        listings: [row.listingId],
      });
    }
    return [...groups.values()].filter((row) => !matches || matches(row.name, row.websiteHost));
  }, [data, tl, matches]);
  const current = data?.finds.find((entry) => entry.source === source) ?? null;
  const found = (current?.rows as Found[] | undefined)?.filter((row) => !matches || matches(row.name));

  const officesSorted = useSiteSortedList(offices, OFFICE_SORTS, { opening: "office", name: nameOf, table: "offices" });
  const officesPager = useSitePager(officesSorted.rows, { isLoading: data === undefined, table: "offices" });
  const rivalsSorted = useSiteSortedList(rivals, RIVAL_SORTS, { opening: "reviews", name: nameOf, table: "rivals" });
  const rivalsPager = useSitePager(rivalsSorted.rows, { isLoading: data === undefined, table: "rivals" });
  const foundSorted = useSiteSortedList(found, FOUND_SORTS, { opening: "business", name: nameOf, table: "found" });
  const foundPager = useSitePager(foundSorted.rows, { isLoading: data === undefined, table: "found" });

  const runFind = () => void action.run(async () => {
    await find({ siteId, source, text: typed });
    setView("found");
  }, { key: "find", fallbackMessage: t("findFailed") });
  const linkAs = (row: Found, role: "OWN" | "RIVAL") => void action.run(() => link({ siteId, listingId: row.listingId, role }), { key: `link:${row.listingId}`, fallbackMessage: t("linkFailed") });
  const stop = (listings: Array<Id<"listings">>) => void action.run(async () => {
    for (const listingId of listings) await unlink({ siteId, listingId });
  }, { key: `unlink:${listings[0]}`, fallbackMessage: t("unlinkFailed") });
  const head = (key: string) => <span className="whitespace-nowrap" title={t(`columns.${key}Hint`)}>{t(`columns.${key}`)}</span>;
  const views = (
    <Select chip={{ label: `${t("show")}: ${t(`views.${view}`)}` }} aria-label={t("show")} value={view} onChange={(next) => setView(next as View)}>
      {VIEWS.map((entry) => <option key={entry} value={entry}>{t(`views.${entry}`)}</option>)}
    </Select>
  );
  const searchBox = { value: search, onChange: setSearch, placeholder: t(`searchPlaceholder.${view}`) };
  const profileHref = (row: Office) => (row.source === "GOOGLE" ? `/app/sites/${siteId}/local${sharedSiteQuery(params) ? `${sharedSiteQuery(params)}&` : "?"}office=${row.listingId}` : row.url);

  return (
    <div className="flex flex-col gap-6">
      <DetailHeader
        back={{ label: t("back"), href: `/app/sites/${siteId}/local${sharedSiteQuery(params)}` }}
        icon={<Link2 className="h-6 w-6 text-brand" />}
        title={t("title")}
        description={t("description")}
      />
      {data && !data.ownSite ? <Notice>{t("notOwnSite")}</Notice> : null}
      {data && data.ownSite && !data.on ? <LocalSetupNotice siteId={siteId} reason="off" /> : null}

      {data?.ownSite ? (
        <SettingsCard title={t("findTitle")}>
          <Field
            label={t("findLabel")}
            hint={t("findHint")}
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
            onKeyDown={(event) => { if (event.key === "Enter" && typed.trim().length > 1) runFind(); }}
            placeholder={t("findPlaceholder")}
          />
          <div>
            <Select chip={{ label: t("whereToLook"), choice: t(`sources.${source}`) }} aria-label={t("whereToLook")} value={source} onChange={(next) => setSource(next as Source)}>
              {SOURCES.map((value) => <option key={value} value={value}>{t(`sources.${value}`)}</option>)}
            </Select>
          </div>
          <FieldHint>{t("findCost")}</FieldHint>
          <div>
            <PagePrimaryAction icon={<Search className="h-4 w-4" />} onClick={runFind} disabled={!data.on || typed.trim().length < 2 || action.isBusy("find")}>
              {action.isBusy("find") ? t("finding") : t("find")}
            </PagePrimaryAction>
          </div>
        </SettingsCard>
      ) : null}

      {view === "competitors" ? (
        <DataTable
          rows={rivalsPager.pageRows}
          rowKey={(row) => row.key}
          onRowClick={(row) => router.push(recordHref(businessRecord({ host: row.websiteHost, listingId: row.listings[0] ?? null })!))}
          search={searchBox}
          filters={views}
          cardHeader={<TableBar footer={rivalsPager.footer} noun="businesses" />}
          empty={{ icon: <Store className="h-8 w-8 text-muted/30" />, label: term ? t("noMatch") : t("rivalsEmpty") }}
          footer={rivalsPager.footer}
          sort={rivalsSorted.tableSort}
          columns={[
            { key: "business", header: t("columns.business"), sortable: true, className: `${CUT_COLUMN.first} min-w-[160px]`, cell: (row) => <RecordLinkCell cut href={recordHref(businessRecord({ host: row.websiteHost, listingId: row.listings[0] ?? null })!)} className="text-[13px] text-foreground">{row.name}</RecordLinkCell> },
            { key: "office", header: head("office"), sortable: true, cell: (row) => <span className="whitespace-nowrap text-[12px] text-secondary">{row.against ?? t("everyOffice")}</span> },
            { key: "reviews", header: t("columns.reviews"), align: "right", sortable: true, cell: (row) => <FigureCell value={row.reviews} /> },
            { key: "rating", header: head("rating"), align: "right", sortable: true, cell: (row) => <FigureCell value={row.rating} text={ratingText(row.rating)} /> },
            {
              key: "actions",
              header: <span className="sr-only">{t("stopTracking")}</span>,
              cell: (row) => <RowActions alwaysVisible><RowIconButton label={t("stopTracking")} tone="danger" onClick={() => stop(row.listings)}><Trash2 className="h-4 w-4" /></RowIconButton></RowActions>,
            },
          ]}
        />
      ) : view === "found" ? (
        <DataTable
          rows={foundPager.pageRows}
          rowKey={(row) => row.listingId}
          search={searchBox}
          filters={views}
          cardHeader={<TableBar footer={foundPager.footer} noun="found" />}
          empty={{ icon: <Search className="h-8 w-8 text-muted/30" />, label: current?.looking ? t("looking") : current ? t("foundEmpty") : t("foundNone") }}
          footer={foundPager.footer}
          sort={foundSorted.tableSort}
          columns={[
            { key: "business", header: t("columns.business"), sortable: true, className: `${CUT_COLUMN.first} min-w-[160px]`, cell: (row) => <span className="block truncate text-[13px] text-foreground" title={[row.name, row.address].filter(Boolean).join(" · ")}>{row.name}</span> },
            { key: "category", header: t("columns.category"), sortable: true, cell: (row) => (row.category ? <TagLabel>{row.category}</TagLabel> : <FigureCell value={null} />) },
            { key: "rating", header: head("rating"), align: "right", sortable: true, cell: (row) => <FigureCell value={row.rating} text={ratingText(row.rating)} /> },
            { key: "reviews", header: t("columns.reviews"), align: "right", sortable: true, cell: (row) => <FigureCell value={row.reviews} /> },
            {
              key: "actions",
              header: <span className="sr-only">{t("columns.pick")}</span>,
              cell: (row) => row.linkedAs === "OWN" ? (
                <StatusLabel tone="success">{t("alreadyYours")}</StatusLabel>
              ) : row.linkedAs === "RIVAL" ? (
                <StatusLabel tone="success">{t("tracked")}</StatusLabel>
              ) : (
                <div className="flex items-center gap-2">
                  <Button variant="quiet" className="whitespace-nowrap" disabled={action.isBusy(`link:${row.listingId}`)} onClick={() => linkAs(row, "OWN")}>{t("thisIsUs")}</Button>
                  <Button variant="quiet" className="whitespace-nowrap" disabled={action.isBusy(`link:${row.listingId}`)} onClick={() => linkAs(row, "RIVAL")}>{tl("watchAsRival")}</Button>
                </div>
              ),
            },
          ]}
        />
      ) : (
        <DataTable
          rows={officesPager.pageRows}
          rowKey={(row) => row.listingId}
          onRowClick={(row) => (row.source === "GOOGLE" ? router.push(profileHref(row)) : window.open(row.url, "_blank", "noopener,noreferrer"))}
          search={searchBox}
          filters={views}
          cardHeader={<TableBar footer={officesPager.footer} noun="offices" />}
          empty={{ icon: <Store className="h-8 w-8 text-muted/30" />, label: term ? t("noMatch") : t("yoursEmpty") }}
          footer={officesPager.footer}
          sort={officesSorted.tableSort}
          columns={[
            { key: "office", header: t("columns.office"), sortable: true, className: `${CUT_COLUMN.first} min-w-[160px]`, cell: (row) => <RecordLinkCell cut href={profileHref(row)} className="text-[13px] text-foreground">{row.source === "GOOGLE" ? officeName(row) : row.name}</RecordLinkCell> },
            { key: "where", header: t("columns.where"), sortable: true, cell: (row) => <TagLabel>{t(`where.${row.source}`)}</TagLabel> },
            { key: "reviews", header: t("columns.reviews"), align: "right", sortable: true, cell: (row) => <FigureCell value={row.reviews} /> },
            { key: "rating", header: head("rating"), align: "right", sortable: true, cell: (row) => <FigureCell value={row.rating} text={ratingText(row.rating)} /> },
            { key: "added", header: t("columns.added"), sortable: true, cell: (row) => <span className="whitespace-nowrap font-mono text-[12px] text-secondary">{formatDay(new Date(row.linkedAt).toISOString().slice(0, 10))}</span> },
            {
              key: "actions",
              header: <span className="sr-only">{t("stopReading")}</span>,
              cell: (row) => <RowActions alwaysVisible><RowIconButton label={t("stopReading")} tone="danger" onClick={() => stop([row.listingId])}><Trash2 className="h-4 w-4" /></RowIconButton></RowActions>,
            },
          ]}
        />
      )}
    </div>
  );
}
