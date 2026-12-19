"use client";

import { useMemo } from "react";
import { useParams } from "next/navigation";
import { useTranslations } from "next-intl";
import type { Id } from "@/convex/_generated/dataModel";
import { formatNumber } from "../../../../sites/_components/siteFormat";
import { useSiteParam } from "../../../../sites/_components/useSiteParam";
import { DEPTH_LISTS, useCentralityBack } from "../../../_components/centrality/centralityHrefs";
import { IN_LIST } from "../../../_components/centrality/centralityPages";
import { CentralityGaps, CentralityMissing } from "../../../_components/centrality/CentralityState";
import { CentralityScreen, PagesTable } from "../../../_components/centrality/CentralityTables";
import { useCentrality } from "../../../_components/centrality/useCentrality";
import { useInsightsHost } from "../../../_components/pages/PagesWords";

/**
 * The pages a box on a big website opens (the Harmonic Centrality canvas, board List; Anthony, 19 December 2026: "1)
 * agree"): whatever group they're in, with a classification menu to narrow them.
 */
export default function InsightsCentralityListPage() {
  const t = useTranslations("insights.centrality");
  const { siteId } = useParams<{ siteId: string }>();
  const id = siteId as Id<"companyWebsites">;
  const host = useInsightsHost(siteId);
  const back = useCentralityBack(siteId);
  const [show] = useSiteParam("show", "every", DEPTH_LISTS);
  const { read, pages, nameOf, month, clicksKept } = useCentrality(id);
  const ready = read !== undefined && read !== "FAILED" && read.state === "READY" ? read : null;
  const own = useMemo(() => pages?.filter(IN_LIST[show]), [pages, show]);
  return (
    <CentralityScreen
      back={{ label: t("title"), href: back }}
      title={t(`lists.${show}`)}
      description={own && host ? t(`listsAbout.${show}`, { count: own.length, pages: formatNumber(own.length), host }) : undefined}
    >
      {!ready || !own ? <CentralityMissing read={ready ? undefined : read} host={host} /> : (
        <>
          <CentralityGaps read={ready} />
          <PagesTable siteId={siteId} pages={own} month={month} clicksKept={clicksKept} nameOf={nameOf} list />
        </>
      )}
    </CentralityScreen>
  );
}
