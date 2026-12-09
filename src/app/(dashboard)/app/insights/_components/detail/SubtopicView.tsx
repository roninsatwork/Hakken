"use client";

import { useEffect, type ReactNode } from "react";
import { useMutation, useQuery } from "convex/react";
import { useTranslations } from "next-intl";
import { Layers } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { StatusLabel } from "@/src/ui/components/screens/StatusLabel";
import { SettingsCard } from "@/src/ui/components/screens/SettingsCard";
import { StepList, type Step } from "@/src/ui/components/screens/StepList";
import { Figure, FigureRow } from "@/src/ui/components/screens/Figure";
import { sitePageHref, subtopicHref, topicPartHref } from "../topicHrefs";
import { fmt } from "../TopicCells";
import { CoverChart, InlineLink, KeywordsScreen } from "./DetailParts";
import { GoogleNotIn, useGoogleChecked } from "../topic/TopicBits";
import { EmptyState, TopicDetailScreen, backToTopic, checkedOfBuild, useLastChecked, useRouteKey, type DetailReady } from "./DetailFrame";
import { PRIORITY_TONE, namedPage, pagesLinkingTo, planRowOf, rowSubtopics, splitAddresses, type Subtopic } from "./detailData";
import { TOPICS_MEASURED } from "@/convex/utils/topicCounts";

/**
 * A subtopic's own page, opened from the topic's plan, its map or a keyword (the Topics canvas's boards "subtopic",
 * "subtopic2" and "subtopic3"): the brief for its page first, then who covers it and its keywords. A subtopic left out
 * says why it has no page for now.
 */
export function SubtopicView() {
  const subtopicKey = useRouteKey("subtopicKey");
  return <TopicDetailScreen>{(ready) => <SubtopicPage ready={ready} subtopicKey={subtopicKey} />}</TopicDetailScreen>;
}

function SubtopicPage({ ready, subtopicKey }: { ready: DetailReady; subtopicKey: string }) {
  const t = useTranslations("insights.topics.detail");
  const { detail } = ready;
  const sub = detail.subtopics.find((entry) => entry.key === subtopicKey);
  if (!sub) {
    return detail.topic.measured
      ? <EmptyState back={backToTopic(ready)} icon={Layers} title={t("empty.subtopicTitle")} description={t("empty.subtopic", { topic: detail.topic.name })} />
      : <EmptyState back={backToTopic(ready)} icon={Layers} title={t("empty.unmeasuredTitle")} description={t("empty.unmeasured", { topic: detail.topic.name, count: TOPICS_MEASURED })} />;
  }
  return sub.page?.kind === "LEAVE" ? <LeftOut ready={ready} sub={sub} /> : <PageBrief ready={ready} sub={sub} />;
}

/** The brief's steps, each page it names opening that page: nothing hidden. */
function briefSteps(ready: DetailReady, briefFor: string | null): Step[] | null {
  const { detail, siteId, topicKey, own, hosts, rows } = ready;
  const brief = briefFor ? detail.briefs.find((entry) => entry.for === briefFor) : undefined;
  if (!brief) return null;
  const linked = (text: string): ReactNode =>
    splitAddresses(text).map((part, at) => {
      if (!part.address) return part.text;
      const page = namedPage(part.text, { own, hosts, detail, rows });
      const href = "subtopic" in page ? subtopicHref(siteId, topicKey, page.subtopic) : sitePageHref(siteId, topicKey, page.host, page.path);
      return <InlineLink key={at} href={href}>{part.text}</InlineLink>;
    });
  return brief.steps.map((step) => ({ title: step.title, heading: splitAddresses(step.title).some((part) => part.address) ? linked(step.title) : undefined, body: step.paragraphs.map(linked) }));
}

/**
 * What to do: the brief as steps. A brief not written yet is asked for as the page opens, and the box says it's being
 * written until it's saved (9 December 2026: each brief is written the first time it's opened). A topic with no advice
 * has no brief to ask for, and says so.
 */
function WhatToDo({ ready, steps, name, briefId }: { ready: DetailReady; steps: Step[] | null; name: string; briefId: string | null }) {
  const t = useTranslations("insights.topics.detail");
  const askBrief = useMutation(api.topicBriefAsk.askBrief);
  const { siteId, topicKey, detail } = ready;
  const askable = !steps && !!briefId && !!detail.advice;
  useEffect(() => {
    // Asked once a page opening, whatever the answer: a brief already being written isn't asked for twice (`askBrief`).
    if (askable && briefId) void Promise.resolve().then(() => askBrief({ siteId, topicKey, briefId })).catch(() => undefined);
  }, [askable, askBrief, siteId, topicKey, briefId]);
  const writing = askable && !!briefId && detail.briefsWriting.includes(briefId);
  return (
    <SettingsCard title={t("subtopic.whatToDo")}>
      {steps ? <StepList steps={steps} />
        : writing ? <EmptyState icon={Layers} title={t("empty.briefWritingTitle")} description={t("empty.briefWriting")} />
          : <EmptyState icon={Layers} title={t("empty.briefTitle")} description={t("empty.brief", { subtopic: name })} />}
    </SettingsCard>
  );
}

/** A subtopic with a page: a page of yours to add to, your main page, or a new page. */
function PageBrief({ ready, sub }: { ready: DetailReady; sub: Subtopic }) {
  const t = useTranslations("insights.topics.detail");
  const { detail, siteId, topicKey, rows, own } = ready;
  const row = planRowOf(detail, sub);
  const answers = row ? rowSubtopics(detail, row) : [sub];
  const keys = new Set(answers.map((entry) => entry.key));
  const list = rows.filter((entry) => entry.sub !== null && keys.has(entry.sub));
  const joined = sub.page?.kind === "JOIN" ? detail.subtopics.find((entry) => entry.mapId === sub.page?.joins) : undefined;
  const path = row?.path ?? joined?.page?.path ?? sub.page?.path ?? null;
  const fresh = (row?.kind ?? joined?.page?.kind ?? sub.page?.kind) === "NEW";
  const overviews = useQuery(api.topicPageScreens.subtopicOverviews, { siteId, topicKey, subtopicKeys: [...keys] });
  // Google's questions and AI Overviews come with the website's next check. With none of the subtopic's keywords
  // checked yet, its boxes are a dash, never 0 or "0 of 0", and the line says how many of the topic's are in.
  const google = useGoogleChecked(ready);
  const steps = briefSteps(ready, row?.id ?? null);
  const checked = useLastChecked(checkedOfBuild(detail.build));
  const onPageOne = list.filter((entry) => entry.you !== null && entry.you <= 10).length;
  const questions = answers.reduce((sum, entry) => sum + entry.questions.length, 0);
  return (
    <KeywordsScreen
      header={{
        back: backToTopic(ready),
        icon: <Layers className="h-6 w-6 text-brand" />,
        title: sub.name,
        description: path ? t(fresh ? "subtopic.descriptionNew" : "subtopic.description", { path }) : undefined,
        pills: (
          <>
            {row ? <StatusLabel tone={PRIORITY_TONE[row.priority]}>{t("priority", { priority: row.priority })}</StatusLabel> : null}
            {checked}
          </>
        ),
      }}
      keywords={{ list, title: t("subtopic.tableTarget"), links: ready.links, last: "todo", filtered: false, id: "keywords" }}
    >
      <GoogleNotIn checked={google} topic={detail.topic.name} host={own} />
      <FigureRow columns={4}>
        <Figure emphasis label={t("subtopic.onPageOne")} value={t("ofTotal", { count: fmt(onPageOne), total: fmt(list.length) })} href="#keywords" />
        <Figure label={t("subtopic.questions")} value={overviews && overviews.checked === 0 ? "–" : fmt(questions)} href={topicPartHref(siteId, topicKey, "questions")} />
        <Figure label={t("subtopic.linking")} value={fresh || !path ? t("subtopic.noneYet") : fmt(pagesLinkingTo(detail, path))} href={topicPartHref(siteId, topicKey, "links")} />
        <Figure label={t("subtopic.aiQuoting")} value={overviews?.shown ? t("ofTotal", { count: fmt(overviews.quoting), total: fmt(overviews.shown) }) : "–"} href={topicPartHref(siteId, topicKey, "ai-overviews")} />
      </FigureRow>
      <CoverChart rows={list} sites={ready.sites} own={own} exportName={`${own}-${topicKey}-${sub.key}`} />
      <WhatToDo ready={ready} steps={steps} name={sub.name} briefId={row?.id ?? null} />
    </KeywordsScreen>
  );
}

/** A subtopic left out: why it has no page for now, and its keywords. */
function LeftOut({ ready, sub }: { ready: DetailReady; sub: Subtopic }) {
  const t = useTranslations("insights.topics.detail");
  const { detail, topicKey, rows, own } = ready;
  const list = rows.filter((entry) => entry.sub === sub.key);
  const steps = briefSteps(ready, sub.mapId);
  const checked = useLastChecked(checkedOfBuild(detail.build));
  return (
    <KeywordsScreen
      header={{
        back: backToTopic(ready),
        icon: <Layers className="h-6 w-6 text-brand" />,
        title: sub.name,
        description: t("subtopic.descriptionLeave"),
        pills: (
          <>
            <StatusLabel tone="neutral">{t("noPageForNow")}</StatusLabel>
            {checked}
          </>
        ),
      }}
      keywords={{ list, title: t("subtopic.tableLeave"), links: ready.links, last: "page", filtered: false, id: "keywords" }}
    >
      <CoverChart rows={list} sites={ready.sites} own={own} exportName={`${own}-${topicKey}-${sub.key}`} />
      <WhatToDo ready={ready} steps={steps} name={sub.name} briefId={sub.mapId} />
    </KeywordsScreen>
  );
}
