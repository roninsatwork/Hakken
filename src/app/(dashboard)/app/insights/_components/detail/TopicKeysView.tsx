"use client";

import { useTranslations } from "next-intl";
import { Network } from "lucide-react";
import { rivalColour } from "@/src/ui/components/charts/SiteCharts";
import { KeywordsScreen, PlaceBands, YOU_COLOUR } from "./DetailParts";
import { TopicDetailScreen, backToTopic, checkedOfBuild, useLastChecked, type DetailReady } from "./DetailFrame";
import { placeOf, topTracked } from "./detailData";

/**
 * A topic's keywords, opened from its Keywords and Missing keywords boxes (the Topics canvas's boards "keys" and
 * "missing"): yours and the tracked website ranking for the most of them, by place, then the keywords.
 */
export function TopicKeysView({ only }: { only: "ranked" | "missing" }) {
  return <TopicDetailScreen>{(ready) => <TopicKeys ready={ready} only={only} />}</TopicDetailScreen>;
}

function TopicKeys({ ready, only }: { ready: DetailReady; only: "ranked" | "missing" }) {
  const t = useTranslations("insights.topics.detail");
  const { detail, rows, own, tracked, topicKey } = ready;
  const name = detail.topic.name;
  const list = rows.filter((row) => (only === "ranked" ? row.you !== null : row.you === null && row.leader !== null));
  // The tracked website ranking for the most of these keywords, so the chart's line about it holds for them.
  const top = topTracked(list, tracked);
  const checked = useLastChecked(checkedOfBuild(detail.build));
  return (
    <KeywordsScreen
      header={{
        back: backToTopic(ready),
        icon: <Network className="h-6 w-6 text-brand" />,
        title: t(only === "ranked" ? "keys.rankedTitle" : "keys.missingTitle", { topic: name }),
        description: t(only === "ranked" ? "keys.rankedDescription" : "keys.missingDescription"),
        pills: checked,
      }}
      keywords={{ list, title: t(only === "ranked" ? "keys.rankedTable" : "keys.missingTable"), links: ready.links, searchConsole: ready.searchConsole }}
    >
      <PlaceBands
        title={top ? t("keys.chartTitle", { host: top.host }) : t("keys.chartTitleAlone")}
        hint={top ? t(top.tied ? "keys.chartHintTied" : "keys.chartHint", { host: top.host }) : t("keys.chartHintAlone")}
        rows={list}
        exportName={`${own}-${topicKey}-${only}-places`}
        lines={[
          { key: "you", name: ready.named(own), colour: YOU_COLOUR, place: (row) => row.you },
          ...(top ? [{ key: "leader", name: top.host, colour: ready.colour[top.host] ?? rivalColour(tracked.indexOf(top.host)), place: (row: typeof list[number]) => placeOf(row, top.host) }] : []),
        ]}
      />
    </KeywordsScreen>
  );
}
