"use client";

import Link from "next/link";
import type { FunctionReturnType } from "convex/server";
import { ExternalLink } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { api } from "@/convex/_generated/api";
import { useSystemSettings } from "@/src/context/SystemSettingsContext";
import { languageName, siteOf } from "@/src/lib/helpfulContentFormat";
import { HakkenMarkdown } from "@/src/ui/components/chat/HakkenMarkdown";
import { formatShortDay } from "../../_learn/learnDates";
import { ABOVE_PANEL, ARTICLE_TEXT, ArticleFacts, LIST_HEADING, readingMinutes, type Story } from "../../_learn/StoryParts";
import { useTopicNames } from "../../_learn/useTopicNames";
import { useCountClick } from "../../_learn/useReading";

/** A Helpful content article on a list, as a reader sees it, in their language: its details and Hakken's summary. */
export type HelpfulArticle = FunctionReturnType<typeof api.libraryArticles.listMoreForReaders>[number];
type Article = HelpfulArticle;
/** An article on its own page: the same, and its whole text (2026-12-06). */
export type HelpfulArticlePage = NonNullable<FunctionReturnType<typeof api.libraryArticles.getForReader>>;

export const helpfulHref = (articleId: string) => `/app/helpful-content/${articleId}`;

/** An article on a list: by when it was added, under its publication (IH5). */
export function helpfulStory(article: Article): Story {
  return { key: article._id, kind: "HELPFUL", title: article.title, summary: article.summary, sourceName: article.publication, publishedAt: article.addedAt, href: helpfulHref(article._id) };
}

const LINK = "underline decoration-foreground/25 underline-offset-4 transition-colors hover:text-foreground";

/**
 * Another site's article in Hakken's layout (Anthony, 2026-12-06: "formatted
 * nicely"): the article text's size and tables, with room between its parts,
 * headings a step up from the words, and lists the same colour as paragraphs.
 */
const WHOLE_ARTICLE = `${ARTICLE_TEXT} [&_h1]:mb-3 [&_h1]:mt-8 [&_h1]:text-[19px] [&_h2]:mb-3 [&_h2]:mt-8 [&_h2]:text-[17px] [&_h3]:mb-2 [&_h3]:mt-6 [&_h3]:text-[15px] [&_p]:mb-4 [&_li]:text-foreground/90 [&_ol]:mb-4 [&_ul]:mb-4 [&_blockquote]:not-italic [&_blockquote]:text-foreground/80`;

/** Hakken's summary and what it means for the reader. On the article's own page the summary is its TL;DR (Anthony, 2026-12-06). */
function HelpfulSummary({ article, tldr = false }: { article: Article; tldr?: boolean }) {
  const t = useTranslations("learn.helpful");
  const tStory = useTranslations("news.story");
  const summary = <p className="text-[16.5px] leading-relaxed text-foreground/85">{article.summary}</p>;
  return (
    <>
      {tldr ? (
        <div data-part="tldr" className="flex flex-col gap-1.5">
          <p className={LIST_HEADING}>{t("tldr")}</p>
          {summary}
        </div>
      ) : summary}
      {article.meaning ? (
        <div className="flex flex-col gap-1.5">
          <p className={LIST_HEADING}>{tStory("meaning")}</p>
          <p className="text-[14px] leading-relaxed text-foreground/85">{article.meaning}</p>
        </div>
      ) : null}
    </>
  );
}

/** Its facts: published, length and reading time, the original's language and topic; with the credit first on its own page. */
function HelpfulFacts({ article, credit = false }: { article: Article; credit?: boolean }) {
  const t = useTranslations("learn.helpful");
  const locale = useLocale();
  const topicName = useTopicNames();
  const year = article.publishedOn ? ` ${article.publishedOn.slice(0, 4)}` : "";
  return (
    <ArticleFacts
      facts={[
        credit ? t("writtenBy", { name: article.author ?? article.publication }) : null,
        article.publishedOn ? t("published", { day: `${formatShortDay(article.publishedOn, locale)}${year}` }) : null,
        article.words ? t("length", { words: article.words.toLocaleString(locale), minutes: readingMinutes(article.words) }) : null,
        article.language ? t("inLanguage", { language: languageName(article.language, locale) }) : null,
        topicName(article.topic),
      ]}
    />
  );
}

/** The original on its own site, in a new tab; each press counted. */
function ReadOriginal({ article, className = "" }: { article: Article; className?: string }) {
  const t = useTranslations("learn.helpful");
  const countClick = useCountClick();
  return (
    <a
      href={article.url}
      target="_blank"
      rel="noopener noreferrer"
      onClick={() => countClick({ type: "WEB", id: article._id })}
      className={`${className} inline-flex items-center gap-1.5 ${LINK}`}
    >
      {t("readOn", { site: siteOf(article.url) })}
      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
    </a>
  );
}

/** Ask Hakken about this article. */
export function AskAboutArticle({ article, className = "" }: { article: Article; className?: string }) {
  const tStory = useTranslations("news.story");
  const { platformName } = useSystemSettings();
  const askHref = `/app/assistant?ask=${encodeURIComponent(tStory("askQuestion", { title: article.title }))}`;
  return <Link href={askHref} className={`${className} ${LINK}`}>{tStory("askHakken", { platformName })}</Link>;
}

/**
 * What a Helpful content article says, below its headline on a front page —
 * Helpful content's lead and News's (insights-helpful-content-plan.md, IH5,
 * IH8): Hakken's summary, what it means for the reader, its facts, the
 * original on its own site in a new tab, and Ask Hakken about it.
 */
export function HelpfulBody({ article }: { article: Article }) {
  return (
    <div className="flex flex-col gap-6">
      <HelpfulSummary article={article} />
      <HelpfulFacts article={article} />
      <p className="flex flex-wrap items-center gap-x-6 gap-y-2 text-[13px] text-secondary">
        <ReadOriginal article={article} className={ABOVE_PANEL} />
        <AskAboutArticle article={article} className={ABOVE_PANEL} />
      </p>
    </div>
  );
}

/**
 * An article on its own page (Anthony, 2026-12-06: "i want to show the proper
 * article so users can learn - we have a credit to the article and the
 * author"; docs/plans/active/helpful-content-whole-article-2026-12-06.md):
 * the TL;DR, what it means, the credit with the way to the original, then the
 * article's text alone in Hakken's layout, under a rule so Hakken's words and
 * the author's never run together. The server sends it without pictures or
 * links (`readerArticleText`).
 */
export function HelpfulWhole({ article }: { article: HelpfulArticlePage }) {
  return (
    <>
      <div className="flex flex-col gap-6">
        <HelpfulSummary article={article} tldr />
        <div data-part="credit" className="flex flex-col gap-2.5">
          <HelpfulFacts article={article} credit />
          <p className="text-[13px] text-secondary">
            <ReadOriginal article={article} />
          </p>
        </div>
      </div>
      {article.body ? (
        <section data-part="whole-article" lang={article.language ?? undefined} className={`${WHOLE_ARTICLE} mt-2 border-t border-border-dim pt-6`}>
          <HakkenMarkdown content={article.body} />
        </section>
      ) : null}
    </>
  );
}
