"use client";

import { useEffect, useMemo } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import type { Id } from "@/convex/_generated/dataModel";
import { MAP_GROUPS_OVER, pathKey } from "@/convex/utils/harmonicCentrality";
import { siteCentralityEye } from "@/convex/utils/sees/eyeData/centrality";
import { HakkenSees } from "@/src/ui/components/screens/HakkenSees";
import { Figure, FigureRow } from "@/src/ui/components/screens/Figure";
import { SectionBar } from "@/src/ui/components/screens/SectionBar";
import { formatNumber } from "../../../sites/_components/siteFormat";
import { groupHref, useCentralityLinks, type DepthList } from "../../_components/centrality/centralityHrefs";
import { groupsOf, IN_LIST, type CentralityPage } from "../../_components/centrality/centralityPages";
import { CentralityGaps, CentralityMissing } from "../../_components/centrality/CentralityState";
import { CentralityScreen, GroupsTable } from "../../_components/centrality/CentralityTables";
import { GroupsMap } from "../../_components/centrality/PagesMap";
import { useCentrality } from "../../_components/centrality/useCentrality";
import { SITE_EYE, WholeMap } from "../../_components/centrality/WholeMap";
import { usePartHref } from "../../_components/pages/pagesHrefs";
import { useInsightsHost } from "../../_components/pages/PagesWords";

/**
 * Insights → Harmonic Centrality (internal-links-build-plan-2026-12-19.md, phases 4 and 5; the canvas's boards Site, Big and
 * None): how easy it is to get to each page of a website, as a map that moves like the Wiki map, then a table. A website
 * with more than 400 pages opens on its groups. The links, places and clicks from home are Site audit's, and the
 * classifications and Google clicks are Insights → Pages'. `?page=` opens the map on a page, as its own screen's Internal
 * links box does.
 */
export default function InsightsCentralityPage() {
  const t = useTranslations("insights.centrality");
  const router = useRouter();
  const { siteId } = useParams<{ siteId: string }>();
  const id = siteId as Id<"companyWebsites">;
  const host = useInsightsHost(siteId);
  const asked = useSearchParams().get("page");
  const { read, pages, colours, nameOf, month, clicksKept } = useCentrality(id);
  const ready = read !== undefined && read !== "FAILED" && read.state === "READY" ? read : null;
  const big = (pages?.length ?? 0) > MAP_GROUPS_OVER;
  const opening = useMemo(() => (asked ? pages?.find((page) => pathKey(page.page).toLowerCase() === pathKey(asked).toLowerCase()) : undefined), [asked, pages]);
  // On a big website a page is found on its group's own map, whose way back is the groups, never this page asked for again.
  const inGroup = big && opening && opening.depth !== 0 ? groupHref(siteId, opening.kind, opening.page) : null;
  useEffect(() => {
    if (inGroup) router.replace(inGroup);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once for the page asked for: the link holds this address, which the move changes
  }, [inGroup === null]);

  return (
    <CentralityScreen title={t("title")} description={t("description", { host })}>
      {!ready || !pages || inGroup ? <CentralityMissing read={ready ? undefined : read} host={host} /> : (
        <>
          <CentralityGaps read={ready} />
          {big ? <Groups siteId={id} host={host} pages={pages} colours={colours} nameOf={nameOf} month={month} clicksKept={clicksKept} notRead={ready.shown!.pages - ready.shown!.read} /> : (
            <WholeMap siteId={id} host={host} pages={pages} every={pages} colours={colours} nameOf={nameOf} month={month} clicksKept={clicksKept} notRead={ready.shown!.pages - ready.shown!.read} opening={opening?.page ?? null} />
          )}
        </>
      )}
    </CentralityScreen>
  );
}

/** A big website: each box opens a list of its pages, whatever group they're in, and the map and table are of its groups. */
function Groups({ siteId, host, pages, colours, nameOf, month, clicksKept, notRead }: { siteId: Id<"companyWebsites">; host: string; pages: readonly CentralityPage[]; colours: ReadonlyMap<string, string>; nameOf: (kind: string) => string; month: string; clicksKept: boolean; notRead: number }) {
  const t = useTranslations("insights.centrality");
  const links = useCentralityLinks(siteId);
  const partHref = usePartHref();
  const groups = useMemo(() => groupsOf(pages), [pages]);
  const eye = useMemo(() => siteCentralityEye(pages, { website: host, group: null, month, clicksKept, nameOf, notRead }), [pages, host, month, clicksKept, nameOf, notRead]);
  const box = (which: DepthList) => {
    const count = pages.filter(IN_LIST[which]).length;
    return <Figure label={t(`boxes.${which}`)} value={formatNumber(count)} about={t(`boxes.${which}About`)} href={count > 0 ? links.list(which) : undefined} />;
  };
  return (
    <>
      <HakkenSees says={[]} steps={[]} advice={SITE_EYE} page={{ screen: SITE_EYE, siteId, data: eye, links: [{ label: t("parts.groupsMap"), href: partHref("map") }, { label: t("parts.groupsTable"), href: partHref("groups") }] }} />
      <FigureRow columns={4}>
        {box("every")}
        {box("one")}
        {box("some")}
        {box("many")}
      </FigureRow>
      <section id="map" className="flex scroll-mt-20 flex-col gap-4">
        <SectionBar title={t("parts.groupsMap")} description={t("parts.groupsMapAbout")} />
        <GroupsMap siteId={siteId} host={host} groups={groups} home={pages.find((page) => page.depth === 0)} colours={colours} nameOf={nameOf} />
      </section>
      <section id="groups" className="flex scroll-mt-20 flex-col gap-4">
        <SectionBar title={t("parts.groupsTable")} description={t("parts.groupsTableAbout")} />
        <GroupsTable siteId={siteId} groups={groups} month={month} clicksKept={clicksKept} nameOf={nameOf} />
      </section>
    </>
  );
}
