"use client";

import type { ComponentProps, ReactNode } from "react";
import { useParams } from "next/navigation";
import { useQuery } from "convex/react";
import { useTranslations } from "next-intl";
import { Lightbulb, Network, Search as SearchIcon } from "lucide-react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { DetailHeader } from "@/src/ui/components/screens/PageHeader";
import HakkenEmptyState from "@/src/ui/components/feedback/HakkenEmptyState";
import { useTopics } from "../TopicsContext";
import type { TopicsModel } from "../topicsModel";
import { groupHref, topicHref, topicsHref } from "../topicHrefs";
import { CheckedOn } from "../map/TopicMapParts";
import { checkedOfBuild } from "../detail/DetailFrame";
import type { TopicDetail } from "./topicPageData";
import { TOPICS_MEASURED } from "@/convex/utils/topicCounts";

/** The boards of a topic drawn here: its own page, and for a measured topic its links, Google's questions and its AI Overviews. */
export type TopicBoard = "topic" | "links" | "questions" | "ai";

/** What a measured topic's board reads, once it's all there. */
export type TopicReady = {
  siteId: Id<"companyWebsites">;
  topicKey: string;
  model: TopicsModel;
  detail: TopicDetail;
  /** Your website's host, and every website compared that Visibility checked and ranks in the topic, yours first. */
  own: string;
  hosts: string[];
  tracked: string[];
  colour: Record<string, string>;
};

const ICONS = { topic: Network, links: Network, questions: SearchIcon, ai: Lightbulb } as const;

/** The topic's key from the address, as `topicHref` wrote it. */
function useTopicKey(): string {
  const { topicKey } = useParams<{ topicKey: string }>();
  try {
    return decodeURIComponent(topicKey ?? "");
  } catch {
    return topicKey ?? "";
  }
}

/**
 * A measured topic's board inside the app's frame (the canvas's `RecordFrame`) once the topic is read. Each board draws
 * its own `DetailHeader` (`useTopicHeader`) above its table, so the header and the table sit in one file. A topic not in
 * the newest check, outside the business, or not measured this month on a board that needs the full check says so
 * plainly under the header.
 */
export function TopicScreen({ board, children }: { board: TopicBoard; children: (ready: TopicReady) => ReactNode }) {
  const t = useTranslations("insights.topics.topic");
  const { siteId, model, loading } = useTopics();
  const topicKey = useTopicKey();
  const detail = useQuery(api.topicScreens.topicDetail, { siteId, topicKey });
  if (loading || detail === undefined) return null;
  if (detail === null || !model) {
    return (
      <div className="flex flex-col gap-6 pb-8">
        <HakkenEmptyState icon={Network} title={t("states.missingTitle")} description={t("states.missing")} />
      </div>
    );
  }
  const own = detail.build.sites[0]?.host ?? model.host;
  // A tracked website that ranks for none of the topic's keywords is left out of every board: a row of noughts says
  // nothing (Anthony, 9 December 2026, agreeing the Topics trims). Your own website always stays.
  const rankedIn = (host: string) => (detail.topic.sites[detail.build.sites.findIndex((site) => site.host === host)]?.ranked ?? 0) > 0;
  const hosts = (model.sites.length ? model.sites : detail.build.sites.map((site) => site.host)).filter((host) => host === own || rankedIn(host));
  const ready: TopicReady = { siteId, topicKey, model, detail, own, hosts, tracked: hosts.filter((host) => host !== own), colour: model.colour };
  const name = detail.topic.name;
  // A topic's own page opens for every topic about the business, as each has a brief (9 December 2026); the other
  // boards read the full check, so only a measured topic's open.
  const opens = board === "topic" ? detail.topic.inBusiness : detail.topic.measured;
  if (opens) return <div className="flex flex-col gap-6 pb-8">{children(ready)}</div>;
  return (
    <div className="flex flex-col gap-6 pb-8">
      <TopicStateHeader board={board} ready={ready} />
      {board === "topic"
        ? <HakkenEmptyState icon={Network} title={t("states.outsideTitle")} description={t("states.outside", { topic: name })} />
        : <HakkenEmptyState icon={Network} title={t("states.unmeasuredTitle")} description={t("states.unmeasured", { topic: name, count: TOPICS_MEASURED })} />}
    </div>
  );
}

function TopicStateHeader({ board, ready }: { board: TopicBoard; ready: TopicReady }) {
  return <DetailHeader {...useTopicHeader(board, ready)} />;
}

/** A topic board's header: back to the topic (or its group, from the topic's own page), its title, and the day checked. */
export function useTopicHeader(board: TopicBoard, ready: TopicReady): ComponentProps<typeof DetailHeader> {
  const t = useTranslations("insights.topics.topic");
  const { detail, siteId, topicKey } = ready;
  const name = detail.topic.name;
  const Icon = ICONS[board];
  const back = board === "topic"
    ? (detail.group ? { label: detail.group.name, href: groupHref(siteId, detail.group.key) } : { label: t("back"), href: topicsHref(siteId) })
    : { label: name, href: topicHref(siteId, topicKey) };
  return {
    back,
    icon: <Icon className="h-6 w-6 text-brand" />,
    title: board === "topic" ? name : t(`${board}.title`, { topic: name }),
    description: board === "topic" ? t("page.description", { topic: name }) : t(`${board}.description`),
    // The days Visibility checked the places, as every Topics page says them (8 December 2026: this said the day the
    // build finished, 7 December, when the places were checked from 27 November).
    pills: <CheckedOn {...checkedOfBuild(detail.build)} />,
  };
}
