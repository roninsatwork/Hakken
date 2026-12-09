"use client";

import { useTranslations } from "next-intl";
import type { Id } from "@/convex/_generated/dataModel";
import { HakkenSees } from "@/src/ui/components/screens/HakkenSees";
import { everyTopicHref, groupHref, topicHref, topicPartHref, yourPagesHref } from "./topicHrefs";
import type { Group, Topic } from "./topicsModel";

/**
 * The eye on a Topical Authority page (8 December 2026): the page's own findings, from the short figures it hands
 * (`topicsEye.ts`), written by the Topical Authority specialist. Its steps link only to Topical Authority's own pages
 * (insights-vision-2026-12-06.md: a click on an Insights page opens an Insights page).
 */
export function TopicsSees({ screen, siteId, data, links }: { screen: string; siteId: string; data: unknown; links: ReadonlyArray<{ label: string; href: string }> }) {
  return <HakkenSees says={[]} steps={[]} advice={screen} page={{ screen, siteId: siteId as Id<"companyWebsites">, data, links }} />;
}

/** The pages most worth a step: the most searches missed first. */
const MOST_LINKS = 8;
const mostMissed = <T extends Topic>(rows: readonly T[]) => [...rows].sort((a, b) => b.missingVolume - a.missingVolume).slice(0, MOST_LINKS);

/**
 * Topics, Every topic or a group: a group's What to do first (`whatToDo`, its address), then Every topic, Your pages,
 * then the groups and topics missing the most searches.
 */
export function useTopicsLinks(siteId: string, topics: readonly Topic[], groups: readonly Group[] | null, whatToDo?: string) {
  const map = useTranslations("insights.topics.map");
  const detail = useTranslations("insights.topics.detail");
  const advice = useTranslations("insights.topics.groupAdvice");
  return [
    ...(whatToDo ? [{ label: advice("title"), href: whatToDo }] : []),
    { label: map("everyTitle"), href: everyTopicHref(siteId) },
    { label: detail("yourPages.title"), href: yourPagesHref(siteId) },
    ...(groups ? mostMissed(groups).map((group) => ({ label: group.name, href: groupHref(siteId, group.id) })) : []),
    ...mostMissed(topics).map((topic) => ({ label: topic.name, href: topicHref(siteId, topic.id) })),
  ];
}

/**
 * A topic's own page: the brief for its page first, as the eye says where the topic stands and leaves the advice to
 * that box (topical-authority-cheap-plan-2026-12-08.md), then the keywords it misses and ranks for, its pages, links, Google's
 * questions and AI Overviews.
 */
export function useTopicLinks(siteId: string, topicKey: string, topic: string) {
  const detail = useTranslations("insights.topics.detail");
  const boards = useTranslations("insights.topics.topic");
  return [
    { label: boards("brief.forTopic", { topic }), href: `${topicHref(siteId, topicKey)}#what-to-do` },
    { label: detail("keys.missingTitle", { topic }), href: topicPartHref(siteId, topicKey, "missing") },
    { label: detail("keys.rankedTitle", { topic }), href: topicPartHref(siteId, topicKey, "keywords") },
    { label: detail("pages.title", { topic }), href: topicPartHref(siteId, topicKey, "pages") },
    { label: boards("links.title", { topic }), href: topicPartHref(siteId, topicKey, "links") },
    { label: boards("questions.title", { topic }), href: topicPartHref(siteId, topicKey, "questions") },
    { label: boards("ai.title", { topic }), href: topicPartHref(siteId, topicKey, "ai-overviews") },
  ];
}
