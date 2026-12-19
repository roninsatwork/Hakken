"use client";

import { useQuery } from "convex/react";
import { useTranslations } from "next-intl";
import { Link2 } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { DetailHeader } from "@/src/ui/components/screens/PageHeader";
import { Notice } from "@/src/ui/components/screens/Notice";
import { SettingsCard } from "@/src/ui/components/screens/SettingsCard";
import { pageAddress } from "@/convex/utils/urlParts";
import { ExternalUrlCell, LinkStatusLabel, PageLinkCell } from "../../../../../_components/SiteCells";
import { SiteFacts } from "../../../../../_components/SiteRecordParts";
import { formatDay, formatNumber } from "../../../../../_components/siteFormat";
import { useRecordBack, useRecordKey, useSiteRecordHref } from "../../../../../_components/siteRecordLinks";
import { useSiteId } from "../../../../../_components/useSite";
import { SiteSees } from "../../../../../_components/SiteSees";
import { useBacklinkStepLinks } from "../../../../../_components/useBacklinkStepLinks";
import { backlinkSees } from "@/convex/utils/sees/eyeData/visibilityLinkLists";
import { LoadingBlock } from "@/src/ui/components/screens/LoadingBlock";

/** Where on a page a link sits, as DataForSEO names it, that has words of its own. */
const PLACES = new Set(["nav", "header", "footer", "content", "aside"]);

/**
 * One backlink's own page (Backlinks › Referring domains › a website › a backlink), opened from a row of a linking
 * website's Backlinks table (docs/plans/active/backlinks-charts-plan-2026-12-01.md). Anthony, 1 December 2026, of a
 * pop-up drawn for it: "this is good but i prefer a detail page". The details sit in two columns under the page it is
 * on, as the pop-up had them.
 */
export default function SiteBacklinkPage() {
  const t = useTranslations("sites.backlinkRecord");
  const tr = useTranslations("sites.record");
  const ta = useTranslations("sites.backlinksAnchors");
  const tn = useTranslations("sites.seesNames");
  const siteId = useSiteId();
  const stepLinks = useBacklinkStepLinks();
  const back = useRecordBack("backlink");
  const recordHref = useSiteRecordHref(siteId);
  const asked = useRecordKey("backlink");
  const record = useQuery(api.siteLinkRecords.backlinkRecord, asked ? { siteId, link: asked } : "skip");
  const link = record?.link ?? null;
  // The website it comes from, for the eye to set this link beside its other links.
  const site = useQuery(api.siteLinkRecords.linkingWebsiteRecord, link ? { siteId, domain: link.domainFrom } : "skip");

  if (!asked) {
    return <DetailHeader back={back} icon={<Link2 className="h-6 w-6 text-brand" />} title={t("missingTitle")} description={t("missingBody")} />;
  }

  const place = link?.location ? (PLACES.has(link.location) ? t(`places.${link.location}`) : link.location) : "–";
  return (
    <div className="flex flex-col gap-9">
      <DetailHeader
        back={back}
        icon={<Link2 className="h-6 w-6 text-brand" />}
        title={link ? t("title", { domain: link.domainFrom }) : t("goneTitle")}
        description={link ? t("description", { domain: link.domainFrom }) : undefined}
        pills={link ? <LinkStatusLabel status={link.status} /> : undefined}
      />
      <SiteSees screen="backlinksLink" links={stepLinks} seen={record?.seen} data={backlinkSees(record, site, { noAnchor: ta("noAnchor"), thisBacklink: tn("thisBacklink"), linksAverage: tn("linksAverage"), followedHeld: tn("followedHeld"), lostHeld: tn("lostHeld") })} />

      {record === undefined ? (
        <LoadingBlock className="h-40" label={tr("loading")} />
      ) : !link ? (
        <Notice>{t("notHeld")}</Notice>
      ) : (
        <SettingsCard title={t("aboutTitle")}>
          {/*
            Each page by its address since 16 December 2026, as every screen names a page: one line, cut with "…", whole
            on hover. The grid lets the facts' table cut it rather than grow past the card.
          */}
          <SiteFacts
            empty="–"
            facts={[{
              key: "page",
              label: <span className="whitespace-nowrap">{t("facts.page")}</span>,
              value: <span className="grid grid-cols-[minmax(0,1fr)]"><ExternalUrlCell url={link.urlFrom} label={pageAddress(link.urlFrom, "")} cut /></span>,
            }]}
          />
          <div className="grid grid-cols-1 gap-x-8 lg:grid-cols-2">
            <SiteFacts
              empty="–"
              facts={[
                {
                  key: "to",
                  label: t("facts.to"),
                  value: <span className="grid grid-cols-[minmax(0,1fr)]"><PageLinkCell href={recordHref({ kind: "page", page: link.pageTo || "/" })} page={link.pageTo || "/"} /></span>,
                },
                { key: "anchor", label: t("facts.anchor"), value: link.anchor || t("emptyAnchor") },
                { key: "attribute", label: t("facts.attribute"), value: link.dofollow ? t("dofollow") : t("nofollow") },
                { key: "place", label: t("facts.place"), value: place },
              ]}
            />
            <SiteFacts
              empty="–"
              facts={[
                { key: "spam", label: t("facts.spam"), value: link.spamScore === null ? "–" : formatNumber(link.spamScore) },
                { key: "pageRank", label: t("facts.pageRank"), value: link.linkRank === null ? "–" : formatNumber(link.linkRank) },
                { key: "onPage", label: t("facts.onPage"), value: link.linksOnPage === null ? "–" : formatNumber(link.linksOnPage) },
                { key: "firstSeen", label: t("facts.firstSeen"), value: formatDay(link.firstSeen) },
                { key: "lastSeen", label: t("facts.lastSeen"), value: formatDay(link.lastSeen) },
              ]}
            />
          </div>
        </SettingsCard>
      )}
    </div>
  );
}
