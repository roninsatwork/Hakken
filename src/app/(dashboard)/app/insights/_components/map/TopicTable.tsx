"use client";

import { useMemo, type ReactNode } from "react";
import { Network } from "lucide-react";
import { useTranslations } from "next-intl";
import type { DataTable } from "@/src/ui/components/screens/DataTable";
import { TableBar } from "@/src/ui/components/screens/TableBar";
import { wordStartMatcher } from "@/convex/utils/wordStarts";
import { RecordLinkCell } from "../../../sites/_components/SiteCells";
import { useSitePager } from "../../../sites/_components/useSitePagedTable";
import { useSiteSortedList, type SiteSortColumns } from "../../../sites/_components/useSiteSort";
import { useSiteSearch } from "../../../sites/_components/useSiteParam";
import { HeadingHint, NAME_COLUMN, NARROW, fmt, mono, pct, plainName, quietDash } from "../TopicCells";
import { leaderOf, type Topic, type TopicsModel } from "../topicsModel";
import { leaderHref, useNamed } from "./TopicMapParts";

type SortKey = "topic" | "volume" | "you" | "its" | "missing";

function topicSorts(model: Pick<TopicsModel, "sites" | "host">): SiteSortColumns<Topic, SortKey> {
  return {
    topic: { value: (row) => row.name, first: "asc" },
    volume: { value: (row) => row.volume, first: "desc" },
    you: { value: (row) => (row.sites[model.host]?.ranked ? row.sites[model.host]?.share ?? null : null), first: "desc" },
    its: { value: (row) => { const top = leaderOf(model, row); return top ? row.sites[top]?.share ?? null : null; }, first: "desc" },
    missing: { value: (row) => row.missing, first: "desc" },
  };
}
const byName = (row: Topic) => row.name;

/** What a page hands `DataTable` for a lean table of topics or groups. */
export type TopicTableProps = Parameters<typeof DataTable<Topic>>[0];

/**
 * A lean table of topics, or of groups (a group carries its topics' figures added up, in a topic's shape): the same
 * columns at each level of the drill-down, Topics to a group to a topic (the Topics canvas's `TopicTable`; Anthony,
 * 6 December 2026: "id like more of a drill down approach - ai - ai agencies etc"). Each page draws the `DataTable`
 * itself, under its own header, with what this hands it.
 */
export function useTopicTable({ model, siteId, list, filters, title, description, word, href }: {
  model: TopicsModel;
  siteId: string;
  list: Topic[];
  filters?: ReactNode;
  title: string;
  description: string;
  word: "topic" | "group";
  /** Where a row's name opens: a group's page. A topic has no page of its own, so its name is plain words. */
  href?: (row: Topic) => string;
}): TopicTableProps {
  const t = useTranslations("insights.topics.map");
  const named = useNamed(model);
  const [search, setSearch, settled] = useSiteSearch();
  const matches = wordStartMatcher(settled.toLowerCase());
  const rows = list.filter((topic) => !matches || matches(topic.name));
  const sorts = useMemo(() => topicSorts(model), [model]);
  const { rows: sorted, tableSort } = useSiteSortedList(rows, sorts, { opening: "missing", name: byName });
  const pager = useSitePager(sorted);
  const groups = word === "group";
  // The heading's example: the biggest of the list, as the canvas named Apps and App development.
  const example = [...list].sort((a, b) => b.volume - a.volume)[0]?.name ?? "";
  const host = model.host;
  return {
    rows: pager.pageRows,
    rowKey: (row) => row.id,
    search: { value: search, onChange: setSearch, placeholder: groups ? t("searchGroups") : t("searchTopics") },
    filters,
    cardHeader: <TableBar footer={pager.footer} noun={groups ? "groups" : "topics"} title={title} description={description} />,
    empty: { icon: <Network className="h-8 w-8 text-muted/30" />, label: groups ? t("noGroup") : t("noTopic") },
    footer: pager.footer,
    sort: tableSort,
    columns: [
      {
        key: "topic",
        header: groups ? <HeadingHint words={t("headGroup")} hover={t("headGroupHover", { example })} /> : <HeadingHint words={t("headTopic")} hover={t("headTopicHover", { example })} />,
        sortable: true,
        className: NAME_COLUMN,
        cell: (row) => (href ? <RecordLinkCell cut href={href(row)}>{row.name}</RecordLinkCell> : plainName(row.name)),
      },
      { key: "volume", header: <HeadingHint words={t("headVolume")} hover={t("headVolumeHover")} />, sortable: true, align: "right", className: NARROW, cell: (row) => mono(fmt(row.volume)) },
      {
        key: "you",
        header: <HeadingHint words={t("headYou")} hover={groups ? t("headYouHoverGroup") : t("headYouHover")} />,
        sortable: true,
        align: "right",
        className: NARROW,
        cell: (row) => { const you = row.sites[host]; return mono(you?.ranked ? pct(you.share) : "–", !you?.ranked); },
      },
      {
        key: "leader",
        header: <HeadingHint words={t("headLeader")} hover={groups ? t("headLeaderHoverGroup") : t("headLeaderHover")} />,
        className: NARROW,
        cell: (row) => { const top = leaderOf(model, row); return top ? <RecordLinkCell href={leaderHref(siteId, row, top)}>{named(top)}</RecordLinkCell> : quietDash(t("noLeader")); },
      },
      {
        key: "its",
        header: <HeadingHint words={t("headIts")} hover={t("headItsHover")} />,
        sortable: true,
        align: "right",
        className: NARROW,
        cell: (row) => { const top = leaderOf(model, row); return mono(top ? pct(row.sites[top]?.share ?? null) : "–", !top); },
      },
      {
        key: "missing",
        header: <HeadingHint words={t("headMissing")} hover={t("headMissingHover")} />,
        sortable: true,
        align: "right",
        className: NARROW,
        // A group's count opens the group's page, with its topics' counts. A topic's is a plain figure.
        cell: (row) => (row.missing === 0 ? mono(fmt(0), true) : href ? <RecordLinkCell className="font-mono text-[12px] text-foreground" href={href(row)}>{fmt(row.missing)}</RecordLinkCell> : mono(fmt(row.missing))),
      },
    ],
  };
}
