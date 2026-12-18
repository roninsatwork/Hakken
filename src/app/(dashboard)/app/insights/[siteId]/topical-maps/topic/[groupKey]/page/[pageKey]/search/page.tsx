"use client";

import { useParams, useSearchParams } from "next/navigation";
import { useQuery } from "convex/react";
import { Search as SearchIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { api } from "@/convex/_generated/api";
import { Figure, FigureRow } from "@/src/ui/components/screens/Figure";
import { Notice } from "@/src/ui/components/screens/Notice";
import { DetailHeader } from "@/src/ui/components/screens/PageHeader";
import { fmt } from "../../../../../../../_components/TopicCells";
import { useMaps } from "../../../../../../../_components/maps/MapsContext";
import { MapLabels, dayOf } from "../../../../../../../_components/maps/MapParts";
import { mapPageHref, mapsHref } from "../../../../../../../_components/maps/mapHrefs";

/** A search on a page of the map (the canvas's Search board): its searches a month, your place and the page it's for. */
export default function MapSearchPage() {
  const t = useTranslations("insights.topicalMaps");
  const { siteId, model } = useMaps();
  const params = useParams<{ groupKey: string; pageKey: string }>();
  const groupKey = decodeURIComponent(params.groupKey);
  const key = decodeURIComponent(params.pageKey);
  const asked = useSearchParams().get("q") ?? "";
  const read = useQuery(api.topicalMapScreens.mapPage, { siteId, groupKey, key });
  if (read === undefined) return null;
  const search = read?.searches.find((each) => each.search === asked);
  const icon = <SearchIcon className="h-6 w-6 text-brand" />;
  if (!read || !search) {
    return (
      <div className="flex flex-col gap-9 pb-8">
        <DetailHeader back={read ? { label: read.page.name, href: mapPageHref(siteId, groupKey, key) } : { label: t("title"), href: mapsHref(siteId) }} icon={icon} title={asked || t("title")} />
        <Notice>{t("search.gone")}</Notice>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-9 pb-8">
      <DetailHeader
        back={{ label: read.page.name, href: mapPageHref(siteId, groupKey, key) }}
        icon={icon}
        title={search.search}
        description={t("search.description", { page: read.page.name, topic: read.topic.name })}
        pills={model ? <MapLabels model={model} /> : undefined}
      />
      <FigureRow columns={3}>
        <Figure label={t("figures.searchesAMonthShort")} about={t("figures.searchesAMonth")} value={search.volume === null ? t("noneYet") : fmt(search.volume)} detail={search.volume === null ? t("noneYetHover") : t("search.onGoogle")} />
        <Figure label={t("columns.place")} value={search.place === null ? "–" : fmt(search.place)} detail={!read.searchConsole ? t("searches.noSearchConsole") : search.page ? t("searches.shows", { page: search.page }) : t("searches.notShown", { day: dayOf(read.finishedAt) })} />
        <Figure named label={t("search.onMapFor")} value={read.page.name} href={mapPageHref(siteId, groupKey, key)} detail={t(`status.${read.page.status === "HAVE" ? "have" : read.page.status === "IMPROVE" ? "improve" : "write"}`)} />
      </FigureRow>
    </div>
  );
}
