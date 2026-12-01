"use client";

import { useState } from "react";
import { useQuery } from "convex/react";
import { useTranslations } from "next-intl";
import { MessageSquareText } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { ukDay } from "@/convex/utils/calendarPeriods";
import { Button } from "@/src/ui/components/screens/Button";
import { Figure, FigureRow } from "@/src/ui/components/screens/Figure";
import { Notice } from "@/src/ui/components/screens/Notice";
import { DetailHeader } from "@/src/ui/components/screens/PageHeader";
import { StatusLabel } from "@/src/ui/components/screens/StatusLabel";
import { TagLabel } from "@/src/ui/components/screens/TagLabel";
import { PageSection } from "../../../../_components/PageSection";
import { VisitLink } from "../../../_components/VisitLink";
import { formatDay } from "../../../_components/siteFormat";
import { useRecordBack, useRecordKey } from "../../../_components/siteRecordLinks";
import { useSiteId } from "../../../_components/useSite";
import { ratingText, useOfficeName } from "../../local/_components/LocalParts";

const DAY_MS = 86_400_000;
const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** How long a review has waited, as a person would say it: days, then months, then years ("Almost 3 years"). */
function waitWords(days: number, wait: (key: string, values?: Record<string, number>) => string): string {
  if (days < 60) return wait("days", { count: days });
  const months = Math.round(days / 30.44);
  if (months < 24) return wait("months", { count: months });
  const years = days / 365.25;
  return years - Math.floor(years) >= 0.75 ? wait("almostYears", { count: Math.ceil(years) }) : wait("years", { count: Math.floor(years) });
}

/**
 * Visibility → Reviews → a review's own page (docs/plans/active/reviews-redo-plan-2026-12-01.md): one of your reviews in
 * full, its stars beside your average, how long it has waited for a reply, the topic it praises, and the reply drafted in
 * your voice to copy and post on Google (`reviewReplyDrafts`), moved here from What customers say. It has no eye: it holds
 * one review and no chart (Anthony, 1 December 2026, the plan's question 4: "ok").
 */
export default function ReviewPage() {
  const t = useTranslations("sites.reviews.record");
  const tw = useTranslations("sites.reviews.record.wait");
  const tr = useTranslations("sites.reviews");
  const tc = useTranslations("sites.record");
  const siteId = useSiteId();
  const officeName = useOfficeName();
  const back = useRecordBack("review");
  const asked = useRecordKey("review");
  const data = useQuery(api.siteReviews.reviewRecord, asked ? { siteId, review: asked } : "skip");
  const [copied, setCopied] = useState(false);
  const icon = <MessageSquareText className="h-6 w-6 text-brand" />;

  if (!asked) return <DetailHeader back={back} icon={icon} title={t("missingTitle")} description={t("missingBody")} />;
  if (data === undefined) return <div className="h-40 animate-pulse rounded-2xl bg-sidebar/30" aria-busy="true" aria-label={tc("loading")} />;
  if (!data.found || !data.review || !data.office) return <DetailHeader back={back} icon={icon} title={t("missingTitle")} description={t("notFound")} />;

  const { review, office } = data;
  const waitedDays = Math.max(0, Math.round((Date.parse(ukDay()) - Date.parse(review.day)) / DAY_MS));
  const praised = review.topics.filter((topic) => topic.praise).sort((left, right) => right.praisedIn - left.praisedIn)[0] ?? null;
  const description = office.source !== "GOOGLE"
    ? t("descriptionElsewhere", { site: tr(`sources.${office.source}`) })
    : office.town
      ? t("description", { office: officeName({ name: office.name, town: office.town }) })
      : t("descriptionNamed", { name: office.name });

  return (
    <div className="flex flex-col gap-6">
      <DetailHeader
        back={back}
        icon={icon}
        title={review.name ?? tr(`sources.${office.source}`)}
        description={description}
        pills={(
          <>
            {review.replyDay ? <StatusLabel tone="success">{t("replied")}</StatusLabel> : <StatusLabel tone="warning">{t("waiting")}</StatusLabel>}
            {review.guide ? <TagLabel>{t("localGuide")}</TagLabel> : null}
          </>
        )}
        action={data.profileUrl ? <VisitLink icon href={data.profileUrl}>{t("openOnGoogle")}</VisitLink> : undefined}
      />

      <FigureRow columns={praised ? 3 : 2}>
        <Figure label={t("figures.stars")} value={review.stars} detail={data.average === null ? undefined : <span className="text-secondary">{t("figures.starsDetail", { average: ratingText(data.average) })}</span>} />
        {review.replyDay ? (
          <Figure label={t("figures.reply")} value={t("replied")} detail={<span className="text-secondary">{review.replyRough ? t("figures.repliedRough") : t("figures.repliedOn", { day: formatDay(review.replyDay) })}</span>} />
        ) : (
          <Figure label={t("figures.waiting")} emphasis value={waitWords(waitedDays, tw)} detail={<span className="text-secondary">{t("figures.since", { day: formatDay(review.day) })}</span>} />
        )}
        {praised ? <Figure label={t("figures.topic")} named value={capital(praised.topic)} detail={<span className="text-secondary">{t("figures.topicDetail", { count: praised.praisedIn, total: data.reviews })}</span>} /> : null}
      </FigureRow>

      <PageSection tight title={t("reviewTitle")}>
        {review.text
          ? <p className="max-w-2xl whitespace-pre-line text-[15px] leading-relaxed text-foreground">“{review.text.trim()}”</p>
          : <p className="text-[13px] text-muted">{t("starsOnly")}</p>}
      </PageSection>

      {!review.replyDay ? (
        <PageSection tight title={t("replyTitle")} description={data.draft ? t("replyHint") : undefined}>
          {data.draft ? (
            <Notice
              action={(
                <Button
                  variant="quiet"
                  onClick={() => {
                    void navigator.clipboard?.writeText(data.draft!);
                    setCopied(true);
                  }}
                >
                  {copied ? t("copied") : t("copy")}
                </Button>
              )}
            >
              {data.draft}
            </Notice>
          ) : (
            <p className="text-[12px] text-secondary">{t("noDraft")}</p>
          )}
        </PageSection>
      ) : null}
    </div>
  );
}
