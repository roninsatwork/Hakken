"use client";

import { useTranslations } from "next-intl";
import type { SiteSortColumns } from "../../../../../sites/_components/useSiteSort";

type Topic = { name: string; covers: string };

export const TOPIC_SORTS: SiteSortColumns<Topic, "topic"> = { topic: { value: (row) => row.name, first: "asc" } };

/** A topic and what it covers, each on one line: the same on Key topics and on what was found on the website. */
export function useTopicColumns() {
  const t = useTranslations("yourWebsites.topics.columns");
  return [
    { key: "topic", header: t("topic"), sortable: true, className: "w-[26%] max-w-0 min-w-[160px]", cell: (row: Topic) => <span title={row.name} className="block truncate text-[13px] text-foreground">{row.name}</span> },
    { key: "covers", header: <span title={t("coversFull")}>{t("covers")}</span>, className: "max-w-0", cell: (row: Topic) => <span title={row.covers} className="block truncate text-[12px] text-secondary">{row.covers}</span> },
  ];
}
