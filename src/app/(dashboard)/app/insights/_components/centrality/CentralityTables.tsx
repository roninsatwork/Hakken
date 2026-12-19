"use client";

import { useMemo, type ReactNode } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Network } from "lucide-react";
import { useTranslations } from "next-intl";
import { wordStartMatcher } from "@/convex/utils/wordStarts";
import { DataTable } from "@/src/ui/components/screens/DataTable";
import { DetailHeader, PageHeader } from "@/src/ui/components/screens/PageHeader";
import { TableBar } from "@/src/ui/components/screens/TableBar";
import { TagLabel } from "@/src/ui/components/screens/TagLabel";
import { TickSelect } from "@/src/ui/components/screens/TickSelect";
import { usePlaceWords } from "../../../sites/_components/CentralityPart";
import { PageLinkCell, RecordLinkCell } from "../../../sites/_components/SiteCells";
import { formatNumber } from "../../../sites/_components/siteFormat";
import { useSitePager } from "../../../sites/_components/useSitePagedTable";
import { useSiteSearch, useTickFilter } from "../../../sites/_components/useSiteParam";
import { useSiteSortedList, type SiteSortColumns } from "../../../sites/_components/useSiteSort";
import { DEPTHS, depthOf, isUnsorted, LINKED, linkedOf, type CentralityGroup, type CentralityPage, type Depth, type Linked } from "./centralityPages";
import { useCentralityLinks } from "./centralityHrefs";

/** Every Harmonic Centrality screen's frame: its header, a back row on a group's or a list's, then its parts. */
export function CentralityScreen({ title, description, back, children }: { title: string; description?: string; back?: { label: string; href: string }; children: ReactNode }) {
  const icon = <Network className="h-6 w-6 text-brand" />;
  return (
    <div className="flex flex-col gap-9 pb-8">
      {back ? <DetailHeader back={back} icon={icon} title={title} description={description} /> : <PageHeader icon={icon} title={title} description={description} divider />}
      {children}
    </div>
  );
}

const NARROW = "w-px whitespace-nowrap";
const mono = (value: string) => <span className="font-mono text-[12px]">{value}</span>;
const head = (words: string, hover: string) => <span title={hover}>{words}</span>;
/** Where the table sits, for the boxes that narrow it. */
export const TABLE_PART = "pages";
const DEPTH_KEY = "depth";
const LINKS_KEY = "links";

/** A box's link: this screen with its table narrowed to the pages behind the number, and nothing else narrowing it. */
export function useNarrowedHref(): (to: { depth?: readonly Depth[]; links?: readonly Linked[] }) => string {
  const pathname = usePathname();
  const query = useSearchParams().toString();
  return (to) => {
    const next = new URLSearchParams(query);
    for (const key of [DEPTH_KEY, LINKS_KEY, "q", "page", "p"]) next.delete(key);
    if (to.depth) next.set(DEPTH_KEY, to.depth.join(","));
    if (to.links) next.set(LINKS_KEY, to.links.join(","));
    const text = next.toString();
    return `${pathname}${text ? `?${text}` : ""}#${TABLE_PART}`;
  };
}

type PageSort = "page" | "kind" | "centrality" | "depth" | "links" | "clicks";

/**
 * A website's pages, the easiest to get to first (the Harmonic Centrality canvas). Beside the map it's filtered by click
 * depth, as the boxes over it are. On a list a box opens, whose pages are already a depth, it's filtered by
 * classification, which takes Click depth's column.
 */
export function PagesTable({ siteId, pages, month, clicksKept, nameOf, list = false }: {
  siteId: string;
  /** Undefined while they load. */
  pages: readonly CentralityPage[] | undefined;
  /** The month the Google clicks are of: "November 2026". */
  month: string;
  clicksKept: boolean;
  nameOf: (kind: string) => string;
  list?: boolean;
}) {
  const t = useTranslations("insights.centrality");
  const ts = useTranslations("sites.centrality");
  const router = useRouter();
  const place = usePlaceWords();
  const links = useCentralityLinks(siteId);
  const [search, setSearch, settled] = useSiteSearch();
  const depth = useTickFilter(DEPTH_KEY, DEPTHS, { fixed: true });
  const linked = useTickFilter(LINKS_KEY, LINKED, { fixed: true });
  const kinds = useMemo(() => [...new Set((pages ?? []).map((page) => page.kind))].sort((left, right) => Number(isUnsorted(left)) - Number(isUnsorted(right)) || nameOf(left).localeCompare(nameOf(right))), [pages, nameOf]);
  const kind = useTickFilter("kind", kinds);
  const matches = wordStartMatcher(settled.toLowerCase());
  const kept = pages?.filter((page) => (!matches || matches(page.page.toLowerCase()))
    && (list ? !kind.picked || kind.picked.includes(page.kind) : !depth.picked || depth.picked.includes(depthOf(page)))
    && (!linked.picked || linked.picked.includes(linkedOf(page))));
  const sorts = useMemo<SiteSortColumns<CentralityPage, PageSort>>(() => ({
    page: { value: (page) => page.page, first: "asc" },
    kind: { value: (page) => (isUnsorted(page.kind) ? null : nameOf(page.kind)), first: "asc" },
    centrality: { value: (page) => page.rank, first: "asc" },
    depth: { value: (page) => page.depth, first: "asc" },
    links: { value: (page) => page.links, first: "desc" },
    clicks: { value: (page) => page.clicks, first: "desc" },
  }), [nameOf]);
  const { rows, tableSort } = useSiteSortedList(kept, sorts, { opening: "centrality", name: (page) => page.page });
  const table = useSitePager(rows, { isLoading: pages === undefined });
  return (
    <DataTable
      rows={table.pageRows}
      rowKey={(page) => page.page}
      onRowClick={(page) => router.push(links.page(page.key))}
      search={{ value: search, onChange: setSearch, placeholder: t("table.search") }}
      filters={
        <>
          {list ? (
            <TickSelect label={t("columns.kind")} choices={kind.all.map((each) => ({ key: each, label: nameOf(each) }))} ticked={kind.ticked} onChange={kind.set} everyWord={t("every")} align="end" />
          ) : (
            <TickSelect label={ts("boxes.depth")} choices={DEPTHS.map((each) => ({ key: each, label: t(`depths.${each}`) }))} ticked={depth.ticked} onChange={depth.set} everyWord={t("every")} align="end" />
          )}
          <TickSelect label={ts("boxes.links")} choices={LINKED.map((each) => ({ key: each, label: t(`linked.${each}`) }))} ticked={linked.ticked} onChange={linked.set} everyWord={t("every")} align="end" />
        </>
      }
      cardHeader={<TableBar footer={table.footer} noun="pages" />}
      empty={{ icon: <Network className="h-8 w-8 text-muted/30" />, label: t("table.noMatch") }}
      footer={table.footer}
      sort={tableSort}
      columns={[
        { key: "page", header: t("columns.page"), sortable: true, className: "w-full max-w-0 min-w-[160px]", cell: (page) => <PageLinkCell href={links.page(page.key)} page={page.page} /> },
        ...(list ? [{ key: "kind", header: t("columns.kind"), sortable: true, className: NARROW, cell: (page: CentralityPage) => <TagLabel>{nameOf(page.kind)}</TagLabel> }] : []),
        { key: "centrality", header: head(ts("boxes.centrality"), t("columns.centralityHover")), sortable: true, align: "right", className: NARROW, cell: (page) => mono(place(page.rank)) },
        ...(list ? [] : [{ key: "depth", header: head(ts("boxes.depth"), t("columns.depthHover")), sortable: true, align: "right" as const, className: NARROW, cell: (page: CentralityPage) => mono(formatNumber(page.depth)) }]),
        { key: "links", header: head(ts("boxes.links"), t("columns.linksHover")), sortable: true, align: "right", className: NARROW, cell: (page) => mono(formatNumber(page.links)) },
        ...(clicksKept ? [{ key: "clicks", header: head(t("columns.clicks"), t("columns.clicksHover", { month })), sortable: true, align: "right" as const, className: NARROW, cell: (page: CentralityPage) => mono(formatNumber(page.clicks)) }] : []),
      ]}
    />
  );
}

type GroupSort = "group" | "pages" | "depth" | "links" | "clicks";

/** A big website's groups, the most pages first (the canvas's board Big). A row opens the group. */
export function GroupsTable({ siteId, groups, month, clicksKept, nameOf }: { siteId: string; groups: readonly CentralityGroup[]; month: string; clicksKept: boolean; nameOf: (kind: string) => string }) {
  const t = useTranslations("insights.centrality");
  const ts = useTranslations("sites.centrality");
  const router = useRouter();
  const links = useCentralityLinks(siteId);
  const [search, setSearch, settled] = useSiteSearch();
  const matches = wordStartMatcher(settled.toLowerCase());
  const kept = groups.filter((group) => !matches || matches(nameOf(group.kind).toLowerCase()));
  const sorts = useMemo<SiteSortColumns<CentralityGroup, GroupSort>>(() => ({
    group: { value: (group) => nameOf(group.kind), first: "asc" },
    pages: { value: (group) => group.pages, first: "desc" },
    depth: { value: (group) => group.depth, first: "asc" },
    links: { value: (group) => group.links, first: "desc" },
    clicks: { value: (group) => group.clicks, first: "desc" },
  }), [nameOf]);
  const { rows, tableSort } = useSiteSortedList(kept, sorts, { opening: "pages", name: (group) => nameOf(group.kind) });
  const table = useSitePager(rows);
  return (
    <DataTable
      rows={table.pageRows}
      rowKey={(group) => group.kind}
      onRowClick={(group) => router.push(links.group(group.kind))}
      search={{ value: search, onChange: setSearch, placeholder: t("table.searchGroups") }}
      cardHeader={<TableBar footer={table.footer} noun="groups" />}
      empty={{ icon: <Network className="h-8 w-8 text-muted/30" />, label: t("table.noGroup") }}
      footer={table.footer}
      sort={tableSort}
      columns={[
        { key: "group", header: t("group"), sortable: true, className: "w-full max-w-0 min-w-[160px]", cell: (group) => <RecordLinkCell href={links.group(group.kind)} cut hover={nameOf(group.kind)}>{nameOf(group.kind)}</RecordLinkCell> },
        { key: "pages", header: head(t("columns.pages"), t("columns.pagesHover")), sortable: true, align: "right", className: NARROW, cell: (group) => mono(formatNumber(group.pages)) },
        { key: "depth", header: head(ts("boxes.depth"), t("columns.depthGroupHover")), sortable: true, align: "right", className: NARROW, cell: (group) => mono(formatNumber(group.depth)) },
        { key: "links", header: head(ts("boxes.links"), t("columns.linksGroupHover")), sortable: true, align: "right", className: NARROW, cell: (group) => mono(formatNumber(group.links)) },
        ...(clicksKept ? [{ key: "clicks", header: head(t("columns.clicks"), t("columns.clicksGroupHover", { month })), sortable: true, align: "right" as const, className: NARROW, cell: (group: CentralityGroup) => mono(formatNumber(group.clicks)) }] : []),
      ]}
    />
  );
}
