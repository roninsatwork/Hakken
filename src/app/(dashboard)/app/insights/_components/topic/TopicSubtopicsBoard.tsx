"use client";

import { useMemo } from "react";
import { useQuery } from "convex/react";
import { useTranslations } from "next-intl";
import { api } from "@/convex/_generated/api";
import { FromToGrid } from "@/src/ui/components/screens/FromToGrid";
import { ChartReadoutTable } from "@/src/ui/components/charts/ChartReadoutTable";
import { DetailHeader } from "@/src/ui/components/screens/PageHeader";
import { TopicChartCard } from "../TopicChartCard";
import { fmt } from "../TopicCells";
import { sitePagesHref, subtopicHref } from "../topicHrefs";
import { useTopicHeader, type TopicReady } from "./TopicScreen";
import { useNamed } from "./TopicBits";
import { subtopicCover, type KeywordRow } from "./topicPageData";

/** Who covers each subtopic of a topic, on a page of its own (Anthony, 9 December 2026: one table a page). */
export function TopicSubtopicsBoard({ ready }: { ready: TopicReady }) {
  const header = useTopicHeader("subtopics", ready);
  const rows = useQuery(api.topicScreens.topicKeywordRows, { siteId: ready.siteId, topicKey: ready.topicKey });
  return (
    <>
      <DetailHeader {...header} />
      {rows !== undefined && <Coverage ready={ready} rows={rows} />}
    </>
  );
}

/**
 * Who covers each subtopic: a row a subtopic, a column a website, each square its keywords on page one. Pointing at a
 * square lists every website for its subtopic, in the readout the seven parts use (Way 3 on the Topics canvas, 7 December
 * 2026). A page of its own since 9 December 2026, opened from Subtopics on page one: one table a page.
 */
function Coverage({ ready, rows }: { ready: TopicReady; rows: KeywordRow[] }) {
  const t = useTranslations("insights.topics.topic.coverage");
  const tt = useTranslations("insights.topics.topic");
  const named = useNamed(ready.own);
  const { detail, hosts, colour, siteId, topicKey } = ready;
  const covers = useMemo(() => subtopicCover(detail, rows), [detail, rows]);
  const byKey = new Map(covers.map((cover) => [cover.key, cover]));
  const siteAt = (host: string) => detail.build.sites.findIndex((site) => site.host === host);
  return (
    <TopicChartCard tracked title={t("title")} hint={t("hint")} exportName={`${ready.own}-${topicKey}-subtopics`} enoughData>
      <FromToGrid
        rows={covers.map((cover) => ({ key: cover.key, label: cover.name, href: subtopicHref(siteId, topicKey, cover.key) }))}
        columns={hosts.map((host) => ({ key: host, label: named(host), href: sitePagesHref(siteId, topicKey, host) }))}
        cell={(key, host) => {
          const cover = byKey.get(key);
          const at = siteAt(host);
          if (!cover || at < 0) return null;
          const count = cover.top10[at] ?? 0;
          const page = cover.page[at];
          const words = { host, count: fmt(count), total: fmt(cover.keywords), subtopic: cover.name };
          return {
            count,
            text: fmt(count),
            label: page ? t("cellPage", { ...words, page }) : t("cell", words),
            colour: colour[host],
            href: subtopicHref(siteId, topicKey, key),
          };
        }}
        readout={(key) => {
          const cover = byKey.get(key);
          if (!cover) return null;
          return (
            <ChartReadoutTable
              heading={cover.name}
              note={t("keywords", { count: cover.keywords })}
              columns={[{ key: "onPageOne", label: t("onPageOne"), tone: "band" }, { key: "page", label: t("page") }]}
              rows={hosts.map((host) => {
                const at = siteAt(host);
                const count = at < 0 ? 0 : cover.top10[at] ?? 0;
                const page = at < 0 ? null : cover.page[at];
                return {
                  key: host,
                  name: named(host),
                  colour: colour[host],
                  cells: {
                    onPageOne: count ? { text: tt("of", { count: fmt(count), total: fmt(cover.keywords) }) } : { text: "–", quiet: true },
                    page: page ? { text: page } : { text: "–", quiet: true },
                  },
                };
              })}
            />
          );
        }}
        legend={[]}
      />
    </TopicChartCard>
  );
}
