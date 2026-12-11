"use client";

import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { DetailHeader } from "@/src/ui/components/screens/PageHeader";
import { useMemo } from "react";
import { TopicsSees } from "../../../_components/TopicsSees";
import { useMaps } from "../../../_components/maps/MapsContext";
import { MapLabels, NoMapYet, PageTable, mapIcon, type ShowKey } from "../../../_components/maps/MapParts";
import { mapsEyeData } from "../../../_components/maps/mapsEye";
import { mapsHref, mapTopicHref } from "../../../_components/maps/mapHrefs";

/**
 * Every page on a website's maps (the canvas's Pages board): one table of every key topic's pages, opened from the figure
 * boxes on those it counts (`?show=have`, `write` or `changed`).
 */
export default function MapPagesPage() {
  const t = useTranslations("insights.topicalMaps");
  const { model, loading, siteId } = useMaps();
  const show = useSearchParams().get("show");
  const eyeData = useMemo(() => (model ? mapsEyeData(model) : null), [model]);
  if (loading) return null;
  if (!model) return <NoMapYet />;
  // You have counts the pages to improve too, so it opens on both.
  const opening: ShowKey[] | undefined = show === "have" ? ["have", "improve"] : show === "improve" || show === "write" || show === "changed" ? [show] : undefined;
  const links = model.topics.map((topic) => ({ label: topic.name, href: mapTopicHref(siteId, topic.key) }));
  return (
    <div className="flex flex-col gap-6 pb-8">
      {eyeData ? <TopicsSees screen="insights.mapPages" siteId={siteId} data={eyeData} links={links} /> : null}
      <DetailHeader
        back={{ label: t("title"), href: mapsHref(siteId) }}
        icon={mapIcon("detail")}
        title={t("pages.title")}
        description={t("pages.description")}
        pills={<MapLabels model={model} />}
      />
      <PageTable key={show ?? "all"} siteId={siteId} list={model.pages} title={t("pages.every")} everyTopic opening={opening} />
    </div>
  );
}
