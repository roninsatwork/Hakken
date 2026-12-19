"use client";

import { useMemo } from "react";
import { useQuery } from "convex/react";
import { useTranslations } from "next-intl";
import { MessageSquareText } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { ukDay } from "@/convex/utils/calendarPeriods";
import { daysBetween, reviewEyeData } from "@/convex/utils/sees/eyeData/visibilityReview";
import { Figure, FigureRow } from "@/src/ui/components/screens/Figure";
import { DetailHeader } from "@/src/ui/components/screens/PageHeader";
import { StatusLabel } from "@/src/ui/components/screens/StatusLabel";
import { TagLabel } from "@/src/ui/components/screens/TagLabel";
import { PageSection } from "../../../../_components/PageSection";
import { SiteSees } from "../../../_components/SiteSees";
import { VisitLink } from "../../../_components/VisitLink";
import { formatDay } from "../../../_components/siteFormat";
import { useRecordBack, useRecordKey, useSiteListHref } from "../../../_components/siteRecordLinks";
import { useSiteId } from "../../../_components/useSite";
import { ratingText, useOfficeName } from "../../local/_components/LocalParts";
import { LoadingBlock } from "@/src/ui/components/screens/LoadingBlock";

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
 * full, its stars beside your average, how long it has waited for a reply and the topic it praises. The reply in your
 * voice is written only when the eye is pressed on a review still waiting, and shown in its panel to copy
 * (advice-in-ask-hakken-2026-12-12.md; Anthony, 12 December 2026: "Reply in the eye"). The eye is handed the page's
 * figures, never the reviewer's name or words (`eyeData/visibilityReview.ts`).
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
  const today = ukDay();
  const site = data?.office ? tr(`sources.${data.office.source}`) : "";
  const eye = useMemo(() => reviewEyeData(data, today, site), [data, today, site]);
  const listHref = useSiteListHref(siteId);
  const tm = useTranslations("sites.menu.pages");
  // Where the eye's "Do first" may lead: back to every review, what they say, and your competitors' reviews.
  const links = useMemo(() => [
    { label: tm("reviewsYours"), href: listHref("reviews") },
    { label: tm("reviewsSay"), href: listHref("reviews/say") },
    { label: tm("reviewsRivals"), href: listHref("reviews/rivals") },
  ], [tm, listHref]);
  const icon = <MessageSquareText className="h-6 w-6 text-brand" />;

  if (!asked) return <DetailHeader back={back} icon={icon} title={t("missingTitle")} description={t("missingBody")} />;
  if (data === undefined) return <LoadingBlock className="h-40" label={tc("loading")} />;
  if (!data.found || !data.review || !data.office) return <DetailHeader back={back} icon={icon} title={t("missingTitle")} description={t("notFound")} />;

  const { review, office } = data;
  const waitedDays = daysBetween(review.day, today);
  const praised = review.topics.filter((topic) => topic.praise).sort((left, right) => right.praisedIn - left.praisedIn)[0] ?? null;
  const description = office.source !== "GOOGLE"
    ? t("descriptionElsewhere", { site: tr(`sources.${office.source}`) })
    : office.town
      ? t("description", { office: officeName({ name: office.name, town: office.town }) })
      : t("descriptionNamed", { name: office.name });

  return (
    <div className="flex flex-col gap-9">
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
      <SiteSees screen="review" seen={null} data={eye} links={links} />

      <FigureRow columns={praised ? 3 : 2}>
        <Figure label={t("figures.stars")} value={review.stars} detail={data.average === null ? undefined : <span className="text-secondary">{t("figures.starsDetail", { average: ratingText(data.average) })}</span>} />
        {review.replyDay ? (
          <Figure label={t("figures.reply")} value={t("replied")} detail={<span className="text-secondary">{review.replyRough ? t("figures.repliedRough") : t("figures.repliedOn", { day: formatDay(review.replyDay) })}</span>} />
        ) : (
          <Figure label={t("figures.waitingShort")} about={t("figures.waiting")} value={waitWords(waitedDays, tw)} detail={<span className="text-secondary">{t("figures.since", { day: formatDay(review.day) })}</span>} />
        )}
        {praised ? <Figure label={t("figures.topic")} named value={capital(praised.topic)} detail={<span className="text-secondary">{t("figures.topicDetail", { count: praised.praisedIn, total: data.reviews })}</span>} /> : null}
      </FigureRow>

      <PageSection tight title={t("reviewTitle")}>
        {review.text
          ? <p className="max-w-2xl whitespace-pre-line text-[15px] leading-relaxed text-foreground">“{review.text.trim()}”</p>
          : <p className="text-[13px] text-muted">{t("starsOnly")}</p>}
      </PageSection>

    </div>
  );
}
