"use client";

import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import type { Id } from "@/convex/_generated/dataModel";
import { HakkenSees } from "@/src/ui/components/screens/HakkenSees";
import { everyTopicHref, groupHref, yourPagesHref } from "./topicHrefs";
import type { Group, Topic } from "./topicsModel";

/**
 * The eye on a Topical Authority page (8 December 2026): the page's own findings, from the short figures it hands
 * (`topicsEye.ts`), written by the Topical Authority specialist. Its steps link only to Topical Authority's own pages
 * (insights-vision-2026-12-06.md: a click on an Insights page opens an Insights page). On a key topic, the whole website
 * or a page to write or improve, a press writes What to do, and `linked` opens the pages it names
 * (advice-in-ask-hakken-2026-12-12.md).
 */
export function TopicsSees({ screen, siteId, data, links, linked }: { screen: string; siteId: string; data: unknown; links: ReadonlyArray<{ label: string; href: string }>; linked?: (text: string) => ReactNode }) {
  return <HakkenSees says={[]} steps={[]} advice={screen} page={{ screen, siteId: siteId as Id<"companyWebsites">, data, links }} {...(linked ? { linked } : {})} />;
}

/** The pages most worth a step: the most searches missed first. */
const MOST_LINKS = 8;
const mostMissed = <T extends Topic>(rows: readonly T[]) => [...rows].sort((a, b) => b.missingVolume - a.missingVolume).slice(0, MOST_LINKS);

/** The groups of the topics missing the most searches, each once, leaving out a group already linked. */
function topicGroups(topics: readonly Topic[], groups: readonly Group[] | null): Topic[] {
  const linked = new Set((groups ? mostMissed(groups) : []).map((group) => group.id));
  const seen = new Set<string>();
  return mostMissed(topics).filter((topic) => {
    if (linked.has(topic.groupKey) || seen.has(topic.groupKey)) return false;
    seen.add(topic.groupKey);
    return true;
  });
}

/**
 * Topics, Every topic or a group: Every topic, Your pages, then the groups missing the most searches, and the groups of the
 * topics missing the most. A topic has no page of its own since 9 December 2026, so its group's page is where it opens. A
 * group's own page links to no other group.
 */
export function useTopicsLinks(siteId: string, topics: readonly Topic[], groups: readonly Group[] | null, ownGroup = false) {
  const map = useTranslations("insights.topics.map");
  const detail = useTranslations("insights.topics.detail");
  return [
    { label: map("everyTitle"), href: everyTopicHref(siteId) },
    { label: detail("yourPages.title"), href: yourPagesHref(siteId) },
    ...(groups ? mostMissed(groups).map((group) => ({ label: group.name, href: groupHref(siteId, group.id) })) : []),
    ...(ownGroup ? [] : topicGroups(topics, groups).map((topic) => ({ label: topic.subject, href: groupHref(siteId, topic.groupKey) }))),
  ];
}
