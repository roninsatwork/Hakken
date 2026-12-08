"use client";

import { useMemo } from "react";
import { useSearchParams } from "next/navigation";
import { Network } from "lucide-react";
import { useTranslations } from "next-intl";
import { DataTable } from "@/src/ui/components/screens/DataTable";
import { DetailHeader } from "@/src/ui/components/screens/PageHeader";
import { SITE_SERIES_COLOURS, SiteBarChart } from "@/src/ui/components/charts/SiteCharts";
import { CHART_COMPARATOR_GREY } from "@/src/ui/components/charts/chartPalette";
import { TopicChartCard } from "../../../_components/TopicChartCard";
import { useTopics } from "../../../_components/TopicsContext";
import { topicHref, topicsHref } from "../../../_components/topicHrefs";
import { standOf, type TopicsModel } from "../../../_components/topicsModel";
import { useTopicTable } from "../../../_components/map/TopicTable";
import { CheckedOn, NoTopics, STANDS, useOffTopics, useShown } from "../../../_components/map/TopicMapParts";
import { TOPICS_MEASURED } from "@/convex/utils/topicCounts";
import { openingKey } from "../../../_components/openingKey";
import { TopicsSees, useTopicsLinks } from "../../../_components/TopicsSees";
import { topicsEyeData } from "../../../_components/topicsEye";

/**
 * Every topic (the Topics canvas's `AllTopicsPage`, board "alltopics", signed off on 6 December 2026): the topics behind
 * Topics' figures, nothing hidden (Anthony, 6 December 2026: "if it goes on a screen we need to show the details, always
 * the detail"). Where you stand in each group, then every topic in a lean table.
 */

/**
 * The chart's colour key is left off: its hover names every bar (Anthony, 6 December 2026: "i dont want these labels if
 * we have hover states on any chart"). The kit's bar chart still draws one until that's settled for every chart, so
 * this chart hides its own, as the canvas did.
 */
const NO_KEY = "[&_.recharts-legend-wrapper]:hidden";

export default function EveryTopicPage() {
  const { siteId, model, loading } = useTopics();
  const params = useSearchParams();
  if (loading) return null;
  if (!model) return <NoTopics />;
  // Keyed on the address, so a box that opens this list narrowed starts its Show menu again.
  return <EveryTopicScreen key={openingKey(params)} model={model} siteId={siteId} />;
}

function EveryTopicScreen({ model, siteId }: { model: TopicsModel; siteId: string }) {
  const t = useTranslations("insights.topics.map");
  const { menu, keep } = useShown(model);
  const offTopics = useOffTopics(model, siteId);
  const eyeLinks = useTopicsLinks(siteId, model.topics, null);
  const eyeData = useMemo(() => topicsEyeData(model, model.topics, null, model.pageCounts.all), [model]);
  const data = model.groups.map((group) => ({
    label: group.name,
    ...Object.fromEntries(STANDS.map((stand) => [stand, group.topics.filter((topic) => standOf(model, topic) === stand).length])),
  }));
  const topics = useTopicTable({
    model,
    siteId,
    list: model.topics.filter(keep),
    filters: menu,
    title: t("topicsTable"),
    word: "topic",
    href: (row) => topicHref(siteId, row.id),
    description: [t("everyTableDescription", { count: TOPICS_MEASURED }), offTopics].filter(Boolean).join(" "),
  });
  return (
    <div className="flex flex-col gap-6 pb-8">
      <TopicsSees screen="insights.everyTopic" siteId={siteId} data={eyeData} links={eyeLinks} />
      <DetailHeader
        back={{ label: t("back"), href: topicsHref(siteId) }}
        icon={<Network className="h-6 w-6 text-brand" />}
        title={t("everyTitle")}
        description={t("everyDescription")}
        pills={<CheckedOn span={model.checked} day={model.rankedOn} />}
      />
      <TopicChartCard tracked title={t("standTitle")} hint={t("standHint")} exportName={`${model.host}-every-topic`} enoughData>
        <div className={NO_KEY}>
          <SiteBarChart
            data={data}
            named
            stacked
            series={[
              { key: "LEAD", name: t("seriesLead"), colour: SITE_SERIES_COLOURS[0] },
              { key: "BEHIND", name: t("seriesBehind"), colour: SITE_SERIES_COLOURS[1] },
              { key: "NONE", name: t("seriesNone"), colour: CHART_COMPARATOR_GREY },
            ]}
          />
        </div>
      </TopicChartCard>
      <div id="topics">
        <DataTable {...topics} footer={topics.footer} />
      </div>
    </div>
  );
}
