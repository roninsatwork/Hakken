"use client";

import { useMemo } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { Network } from "lucide-react";
import { useTranslations } from "next-intl";
import type { Id } from "@/convex/_generated/dataModel";
import HakkenEmptyState from "@/src/ui/components/feedback/HakkenEmptyState";
import { formatNumber } from "../../../../sites/_components/siteFormat";
import { useCentralityBack } from "../../../_components/centrality/centralityHrefs";
import { CentralityGaps, CentralityMissing } from "../../../_components/centrality/CentralityState";
import { CentralityScreen } from "../../../_components/centrality/CentralityTables";
import { useCentrality } from "../../../_components/centrality/useCentrality";
import { WholeMap } from "../../../_components/centrality/WholeMap";
import { useInsightsHost } from "../../../_components/pages/PagesWords";

/**
 * One group of a big website's pages (the Harmonic Centrality canvas, board Group): the same boxes, map and table as a
 * whole website's, for one classification. The map draws the easiest to get to, and the table has them all.
 */
export default function InsightsCentralityGroupPage() {
  const t = useTranslations("insights.centrality");
  const { siteId } = useParams<{ siteId: string }>();
  const id = siteId as Id<"companyWebsites">;
  const params = useSearchParams();
  const kind = params.get("group") ?? "";
  const host = useInsightsHost(siteId);
  const back = useCentralityBack(siteId);
  const { read, pages, colours, nameOf, month, clicksKept } = useCentrality(id);
  const ready = read !== undefined && read !== "FAILED" && read.state === "READY" ? read : null;
  const own = useMemo(() => pages?.filter((page) => page.kind === kind && page.depth !== 0), [pages, kind]);
  const name = pages ? nameOf(kind) : "";
  return (
    <CentralityScreen
      back={{ label: t("title"), href: back }}
      title={own?.length === 0 ? t("noGroup.title") : name || t("title")}
      description={own && own.length > 0 ? t("groupDescription", { count: own.length, pages: formatNumber(own.length), host }) : undefined}
    >
      {!ready || !pages || !own ? <CentralityMissing read={ready ? undefined : read} host={host} />
        : own.length === 0 ? <HakkenEmptyState icon={Network} title={t("noGroup.title")} description={t("noGroup.description", { host })} /> : (
          <>
            <CentralityGaps read={ready} />
            <WholeMap siteId={id} host={host} pages={own} every={pages} colours={colours} nameOf={nameOf} month={month} clicksKept={clicksKept} notRead={ready.shown!.pages - ready.shown!.read} opening={params.get("page")} group={name} />
          </>
        )}
    </CentralityScreen>
  );
}
