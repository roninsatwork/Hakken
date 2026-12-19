"use client";

import { useMemo } from "react";
import { useParams } from "next/navigation";
import { useQuery } from "convex/react";
import { Library } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import Header from "@/src/ui/components/layout/Header";
import HakkenEmptyState from "@/src/ui/components/feedback/HakkenEmptyState";
import { DetailHeader } from "@/src/ui/components/screens/PageHeader";
import { HakkenSees } from "@/src/ui/components/screens/HakkenSees";
import { articleEyeData } from "@/convex/utils/sees/eyeData/readingRoom";
import { LearnShell } from "../../_learn/LearnShell";
import { LIST_HEADING, StoryList } from "../../_learn/StoryParts";
import { useTopicNames } from "../../_learn/useTopicNames";
import { StoryKicker } from "../../news/_components/NewsStory";
import { AskAboutArticle, HelpfulWhole, helpfulStory, type HelpfulArticle } from "../_components/HelpfulArticle";
import { useCountReading } from "../../_learn/useReading";
import { useOwnWebsite } from "../../_learn/useOwnWebsite";
import { LoadingBlock } from "@/src/ui/components/screens/LoadingBlock";

/**
 * One Helpful content article on its own page (docs/plans/active/insights-
 * helpful-content-plan.md, IH7, board 2; the whole article since
 * helpful-content-whole-article-2026-12-06.md): the TL;DR, the credit with
 * the original in a new tab, the whole article, Ask Hakken about it, and more
 * on its topic. A draft, or one taken down, reads as not here.
 *
 * Its eye writes what the article means for the company's own website when
 * it's pressed (advice-in-ask-hakken-2026-12-12.md, question 5; Anthony,
 * 12 December 2026: "News in the eye"), in place of the line every client once read.
 */
export default function HelpfulArticlePage() {
  const t = useTranslations("learn.helpful");
  const language = useLocale();
  const params = useParams();
  const article = useQuery(api.libraryArticles.getForReader, { articleId: params.articleId as Id<"libraryArticles">, language });
  // A view, then a read at 30 seconds or its end (content-people-knowledge-plan.md, phase 4).
  const endRef = useCountReading(article ? { type: "WEB", id: article._id } : null);
  const back = { label: t("back"), href: "/app/helpful-content" };
  const icon = <Library className="h-6 w-6 text-brand" />;
  const siteId = useOwnWebsite();
  const eyeData = useMemo(() => (article ? articleEyeData(article) : null), [article]);

  if (article === undefined) {
    return (
      <>
        <Header />
        <LoadingBlock className="h-24" />
      </>
    );
  }

  if (article === null) {
    return (
      <LearnShell header={<DetailHeader back={back} icon={icon} title={t("notFoundTitle")} />}>
        <HakkenEmptyState icon={Library} title={t("notFoundTitle")} description={t("notFoundDescription")} />
      </LearnShell>
    );
  }

  return (
    <LearnShell current={article.topic ? `helpful-${article.topic}` : "helpful"} header={<DetailHeader back={back} icon={icon} title={article.title} />}>
      {eyeData && siteId ? <HakkenSees says={[]} steps={[]} page={{ screen: "readingRoom.article", siteId, data: eyeData }} /> : null}
      <article className="flex flex-col gap-5">
        <StoryKicker kind="HELPFUL" sourceName={article.publication} publishedAt={article.addedAt} />
        <HelpfulWhole article={article} />
      </article>
      <div ref={endRef} aria-hidden="true" />
      <p className="text-[13px] text-secondary">
        <AskAboutArticle article={article} />
      </p>
      <MoreOnTopic article={article} />
    </LearnShell>
  );
}

/** "More on <topic>" under the article — or the newest others when it has no topic — one line each. */
function MoreOnTopic({ article }: { article: HelpfulArticle }) {
  const t = useTranslations("learn.helpful");
  const language = useLocale();
  const topicName = useTopicNames();
  const more = useQuery(api.libraryArticles.listMoreForReaders, { language, exclude: article._id, ...(article.topic ? { topic: article.topic } : {}) });
  if (!more || more.length === 0) return null;
  const topic = topicName(article.topic);
  return (
    <section data-part="more-on-topic" aria-labelledby="helpful-more" className="mt-8 flex flex-col gap-2 border-t border-border-dim pt-6">
      <h2 id="helpful-more" className={LIST_HEADING}>{topic ? t("moreOn", { topic }) : t("moreArticles")}</h2>
      <StoryList stories={more.map(helpfulStory)} />
    </section>
  );
}
