"use client";

import { useMemo } from "react";
import { useTranslations } from "next-intl";
import type { Id } from "@/convex/_generated/dataModel";
import { MAP_PAGES_MOST } from "@/convex/utils/harmonicCentrality";
import { siteCentralityEye } from "@/convex/utils/sees/eyeData/centrality";
import { HakkenSees } from "@/src/ui/components/screens/HakkenSees";
import { Figure, FigureRow } from "@/src/ui/components/screens/Figure";
import { SectionBar } from "@/src/ui/components/screens/SectionBar";
import { formatNumber } from "../../../sites/_components/siteFormat";
import { depthOf, type CentralityPage } from "./centralityPages";
import { PagesTable, TABLE_PART, useNarrowedHref } from "./CentralityTables";
import { PagesMap } from "./PagesMap";
import { usePartHref } from "../pages/pagesHrefs";

/** The screens' keys in the eye's screen list (`convex/utils/sees/screenEntries/insights.ts`). */
export const SITE_EYE = "insights.centrality";
const GROUP_EYE = "insights.centralityGroup";

/**
 * Four boxes, the map and the table (the Harmonic Centrality canvas, boards Site and Group): every page of a website, or
 * one group of a big one's. Each box narrows the table to the pages behind its number.
 */
export function WholeMap({ siteId, host, pages, every, colours, nameOf, month, clicksKept, notRead, opening, group }: {
  siteId: Id<"companyWebsites">;
  host: string;
  pages: readonly CentralityPage[];
  every: readonly CentralityPage[];
  colours: ReadonlyMap<string, string>;
  nameOf: (kind: string) => string;
  month: string;
  clicksKept: boolean;
  /** Pages of the website whose words couldn't be read. */
  notRead: number;
  opening: string | null;
  /** The group's name, on a group's own screen. */
  group?: string;
}) {
  const t = useTranslations("insights.centrality");
  const narrowed = useNarrowedHref();
  const partHref = usePartHref();
  const count = (keep: (page: CentralityPage) => boolean) => pages.filter(keep).length;
  const one = count((page) => page.depth === 1);
  const some = count((page) => page.depth === 2 || page.depth === 3);
  const many = count((page) => depthOf(page) === "4");
  const none = count((page) => page.noLinks === "NONE");
  const about = (key: "every" | "one" | "some" | "many") => (group ? t(`boxes.${key}Group`, { group }) : t(`boxes.${key}About`));
  // The home page has the middle of a group's map, so it takes one of the places.
  const drawn = Math.min(pages.length, MAP_PAGES_MOST - (group ? 1 : 0));
  const eye = useMemo(() => siteCentralityEye(pages, { website: host, group: group ?? null, month, clicksKept, nameOf, notRead }), [pages, host, group, month, clicksKept, nameOf, notRead]);
  return (
    <>
      {/* A press names the parts of this page it read, so a step never leaves Insights. */}
      <HakkenSees says={[]} steps={[]} advice={group ? GROUP_EYE : SITE_EYE} page={{ screen: group ? GROUP_EYE : SITE_EYE, siteId, data: eye, links: [{ label: group ? t("parts.groupMap") : t("parts.map"), href: partHref("map") }, { label: group ? t("parts.groupTable") : t("parts.table"), href: partHref(TABLE_PART) }] }} />
      <FigureRow columns={4}>
        <Figure label={t("boxes.every")} value={formatNumber(pages.length)} about={about("every")} href={narrowed({})} />
        <Figure label={t("boxes.one")} value={formatNumber(one)} about={about("one")} href={one > 0 ? narrowed({ depth: ["1"] }) : undefined} />
        <Figure label={t("boxes.some")} value={formatNumber(some)} about={about("some")} href={some > 0 ? narrowed({ depth: ["2", "3"] }) : undefined} />
        {group ? (
          <Figure label={t("boxes.many")} value={formatNumber(many)} about={about("many")} href={many > 0 ? narrowed({ depth: ["4"] }) : undefined} />
        ) : (
          <Figure label={t("boxes.none")} value={formatNumber(none)} about={t("boxes.noneAbout")} href={none > 0 ? narrowed({ links: ["NONE"] }) : undefined} />
        )}
      </FigureRow>
      <section id="map" className="flex scroll-mt-20 flex-col gap-4">
        <SectionBar title={group ? t("parts.groupMap") : t("parts.map")} description={drawn < pages.length ? t("parts.mapCut", { shown: formatNumber(drawn), total: formatNumber(pages.length) }) : t("parts.mapAbout")} />
        <PagesMap key={group ?? ""} siteId={siteId} host={group ? t("groupOn", { group, host }) : host} pages={pages} every={every} total={every.length} most={MAP_PAGES_MOST} colours={colours} nameOf={nameOf} opening={opening} classification={!group} />
      </section>
      <section id={TABLE_PART} className="flex scroll-mt-20 flex-col gap-4">
        <SectionBar title={group ? t("parts.groupTable") : t("parts.table")} description={t("parts.tableAbout")} />
        <PagesTable siteId={siteId} pages={pages} month={month} clicksKept={clicksKept} nameOf={nameOf} />
      </section>
    </>
  );
}
