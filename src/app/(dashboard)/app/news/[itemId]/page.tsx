"use client";

import { useMemo } from "react";
import { useParams } from "next/navigation";
import { useQuery } from "convex/react";
import { Newspaper } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import Header from "@/src/ui/components/layout/Header";
import HakkenEmptyState from "@/src/ui/components/feedback/HakkenEmptyState";
import { DetailHeader } from "@/src/ui/components/screens/PageHeader";
import { HakkenSees } from "@/src/ui/components/screens/HakkenSees";
import { storyEyeData } from "@/convex/utils/sees/eyeData/readingRoom";
import { LearnShell } from "../../_learn/LearnShell";
import { localDay } from "../../_learn/learnDates";
import { StoryBody, StoryKicker } from "../_components/NewsStory";
import { useCountReading } from "../../_learn/useReading";
import { useOwnWebsite } from "../../_learn/useOwnWebsite";
import { LoadingBlock } from "@/src/ui/components/screens/LoadingBlock";

/**
 * One story on its own page (docs/plans/active/knowledge-news-and-digest-
 * plan.md, revised again 2026-10-01, R10), as every row in Sites has a screen
 * behind it: what it says, a Google update's rollout, the original, and Ask
 * Hakken about it. One taken down reads as not here.
 *
 * Its eye writes what the story means for the company's own website when it's
 * pressed (advice-in-ask-hakken-2026-12-12.md, question 5; Anthony, 12 December
 * 2026: "News in the eye"), in place of the line every client once read.
 */
export default function NewsStoryPage() {
  const t = useTranslations("news.story");
  const language = useLocale();
  const params = useParams();
  const item = useQuery(api.news.getNewsItem, { itemId: params.itemId as Id<"newsItems">, language });
  // A view, then a read at 30 seconds or its end (content-people-knowledge-plan.md, phase 4).
  const endRef = useCountReading(item ? { type: "STORY", id: item._id } : null);
  const back = { label: t("back"), href: "/app/news" };
  const siteId = useOwnWebsite();
  const eyeData = useMemo(() => (item ? storyEyeData(item) : null), [item]);

  if (item === undefined) {
    return (
      <>
        <Header />
        <LoadingBlock className="h-24" />
      </>
    );
  }

  if (item === null) {
    return (
      <LearnShell header={<DetailHeader back={back} icon={<Newspaper className="h-6 w-6 text-brand" />} title={t("notFoundTitle")} />}>
        <HakkenEmptyState icon={Newspaper} title={t("notFoundTitle")} description={t("notFoundDescription")} />
      </LearnShell>
    );
  }

  return (
    <LearnShell header={<DetailHeader back={back} icon={<Newspaper className="h-6 w-6 text-brand" />} title={item.title} />}>
      {eyeData && siteId ? <HakkenSees says={[]} steps={[]} page={{ screen: "readingRoom.story", siteId, data: eyeData }} /> : null}
      <article className="flex flex-col gap-5">
        <StoryKicker kind={item.kind} sourceName={item.sourceName} publishedAt={item.publishedAt} />
        <StoryBody item={item} today={localDay()} />
      </article>
      <div ref={endRef} aria-hidden="true" />
    </LearnShell>
  );
}
