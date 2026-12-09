"use client";

import type { ReactNode } from "react";
import { useQuery } from "convex/react";
import { useTranslations } from "next-intl";
import { Network } from "lucide-react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { SettingsCard } from "@/src/ui/components/screens/SettingsCard";
import { StepList, type Step } from "@/src/ui/components/screens/StepList";
import HakkenEmptyState from "@/src/ui/components/feedback/HakkenEmptyState";
import { InlineLink, pathOf, samePage, splitAddresses } from "./AdviceWords";
import { groupSitePageHref, yourPageHref } from "../topicHrefs";
import type { Group } from "../topicsModel";
import { GROUPS_ADVISED } from "@/convex/utils/topicCounts";

/**
 * A group's What to do (the Topics canvas's `GroupAdvice`, 9 December 2026; Anthony: "only create what to do for the
 * main topics pages leaving the report shorter"): where you stand in the group, then a step for each of the topics
 * that miss the most searches, each with the one page for it. It's the only advice: a topic has no page of its own
 * since 9 December 2026 ("remove the detail pages for the sub topics down"). The specialist writes it with the monthly
 * check (`topicAdviceRun.adviseStep`); the step headings are made here from the figures.
 */
export function GroupAdvice({ siteId, group, own }: { siteId: Id<"companyWebsites">; group: Group; own: string }) {
  const t = useTranslations("insights.topics.groupAdvice");
  const held = useQuery(api.topicScreens.groupAdvice, { siteId, groupKey: group.id });
  if (held === undefined) return null;
  // Every page the words may name is a page ranking in the group's topics: yours, or a tracked website's.
  const hostOf = new Map<string, string>();
  for (const topic of group.topics) {
    for (const [host, figures] of Object.entries(topic.sites)) {
      if (figures.page && (host === own || !hostOf.has(samePage(figures.page)))) hostOf.set(samePage(figures.page), host);
    }
  }
  const hrefOf = (host: string, path: string) => (host === own ? yourPageHref(siteId, path) : groupSitePageHref(siteId, group.id, host, path));
  const linked = (text: string): ReactNode =>
    splitAddresses(text).map((part, at) => {
      if (!part.address) return part.text;
      const slash = part.text.indexOf("/");
      const named = slash > 0 ? { host: part.text.slice(0, slash), path: part.text.slice(slash) } : { host: hostOf.get(samePage(part.text)) ?? own, path: part.text };
      const host = Object.keys(group.sites).find((each) => each.replace(/^www\./, "").toLowerCase() === named.host.replace(/^www\./, "").toLowerCase()) ?? named.host;
      return <InlineLink key={at} href={hrefOf(host, pathOf(named.path))}>{part.text}</InlineLink>;
    });
  const advice = held.advice;
  if (!advice) {
    const [title, words] = held.failed
      ? [t("failedTitle"), t("failed", { group: group.name })]
      : held.never === "OTHER"
        ? [t("otherTitle"), t("other")]
      : held.never === "NOT_SOLD"
        ? [t("notSoldTitle"), t("notSold", { group: group.name })]
      : held.running && !held.advised
        ? [t("writingTitle"), t("writing")]
        : !held.advised
          ? [t("comingTitle"), t("coming")]
          : group.missing === 0
            ? [t("noneTitle"), t("none", { group: group.name })]
            : [t("notPickedTitle"), t("notPicked", { group: group.name, count: GROUPS_ADVISED })];
    return (
      <SettingsCard title={t("title")}>
        <HakkenEmptyState icon={Network} title={title} description={words} />
      </SettingsCard>
    );
  }
  const steps: Step[] = advice.steps.map((step) => {
    const title = step.page ? t("addTo", { page: step.page, topic: step.topic }) : t("makePage", { topic: step.topic });
    return {
      title,
      // The page in the heading opens it, as the words do (Anthony, 6 December 2026: "always the detail").
      heading: step.page
        ? t.rich("addToRich", { topic: step.topic, path: step.page, page: (chunks) => <InlineLink href={yourPageHref(siteId, step.page as string)}>{chunks}</InlineLink> })
        : undefined,
      body: [linked(step.paragraph)],
    };
  });
  return (
    <SettingsCard title={t("title")}>
      <div className="flex max-w-3xl flex-col gap-3 pb-3 text-[13px] leading-relaxed text-foreground/80">
        <p>{linked(advice.stand)}</p>
      </div>
      <StepList steps={steps} />
    </SettingsCard>
  );
}
