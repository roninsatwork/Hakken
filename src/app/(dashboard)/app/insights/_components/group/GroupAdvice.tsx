"use client";

import { Fragment, useMemo, type ReactNode } from "react";
import Link from "next/link";
import { useQuery } from "convex/react";
import { useTranslations } from "next-intl";
import { Network } from "lucide-react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { buttonClasses } from "@/src/ui/components/screens/Button";
import { SettingsCard } from "@/src/ui/components/screens/SettingsCard";
import { StepList, type Step } from "@/src/ui/components/screens/StepList";
import HakkenEmptyState from "@/src/ui/components/feedback/HakkenEmptyState";
import { InlineLink, pathOf, samePage, splitAddresses } from "./AdviceWords";
import { groupHref, groupSiteHref, groupSitePageHref, yourPageHref } from "../topicHrefs";
import type { Group, TopicsModel } from "../topicsModel";
import { GROUPS_ADVISED, WHOLE_WEBSITE } from "@/convex/utils/topicCounts";

/** The headings of the steps a page shows, for its eye, so its advice and the page's are the same. None where there are none. */
export function useStepTitles(siteId: Id<"companyWebsites">, groupKey: string): { whatToDo?: string[] } {
  const held = useQuery(api.topicScreens.groupAdvice, { siteId, groupKey });
  return useMemo(() => {
    if (held?.steps.length) return { whatToDo: held.steps.map((step) => step.title) };
    return held?.stepsIn ? { whatToDo: [`See What to do in ${held.stepsIn.name}`] } : {};
  }, [held]);
}

/**
 * Steps written from the pages themselves, by Ask Hakken for a key topic: each heading and paragraph as saved, with the pages they
 * name opening. Where you stand comes first, a paragraph a line, as the specialist's `stand` did below (Anthony, 10 December 2026:
 * "Put it on").
 */
function WrittenSteps({ steps, stand = [], linked }: { steps: ReadonlyArray<{ title: string; paragraphs: string[] }>; stand?: readonly string[]; linked: (text: string) => ReactNode }) {
  const t = useTranslations("insights.topics.groupAdvice");
  return (
    <SettingsCard title={t("title")}>
      {stand.length ? (
        <div className="flex max-w-3xl flex-col gap-3 pb-3 text-[13px] leading-relaxed text-foreground/80" data-part="stand">
          {stand.map((line, at) => <p key={at}>{linked(line)}</p>)}
        </div>
      ) : null}
      <StepList steps={steps.map((step) => ({ title: step.title, heading: splitAddresses(step.title).some((part) => part.address) ? linked(step.title) : undefined, body: step.paragraphs.map(linked) }))} />
    </SettingsCard>
  );
}

/**
 * What to do on every page of the website, on Topics: what most of its pages lack, said once (10 December 2026). Nothing shows
 * where there's none. A tracked website's page opens in the group it ranks in.
 */
export function WebsiteAdvice({ siteId, model }: { siteId: Id<"companyWebsites">; model: TopicsModel }) {
  const held = useQuery(api.topicScreens.groupAdvice, { siteId, groupKey: WHOLE_WEBSITE });
  if (!held?.steps.length) return null;
  const hrefOf = (host: string, path: string) => {
    if (host === model.host) return yourPageHref(siteId, path);
    const topic = model.topics.find((each) => { const page = each.sites[host]?.page; return !!page && samePage(page) === samePage(path); });
    return topic ? groupSitePageHref(siteId, topic.groupKey, host, topic.sites[host]?.page ?? path) : null;
  };
  const linked = (text: string): ReactNode =>
    splitAddresses(text).map((part, at) => {
      const slash = part.text.indexOf("/");
      const href = part.address ? hrefOf(slash > 0 ? part.text.slice(0, slash) : model.host, part.text.slice(slash)) : null;
      return href ? <InlineLink key={at} href={href}>{part.text}</InlineLink> : part.text;
    });
  return <WrittenSteps steps={held.steps} linked={linked} />;
}

/**
 * A group's What to do (the Topics canvas's `GroupAdvice`, 9 December 2026; Anthony: "only create what to do for the
 * main topics pages leaving the report shorter"): where you stand in the group, then a step for each of the topics
 * that miss the most searches, each with the one page for it. It's the only advice: a topic has no page of its own
 * since 9 December 2026 ("remove the detail pages for the sub topics down"). Since 10 December 2026 Ask Hakken writes
 * a key topic's steps with the Topical Authority specialist (`topicTeamAdvice.teamStep`). A website with no key topics has them
 * worded in code (`topicAdviceRun.adviseStep`). A build before that shows the specialist's, with
 * headings made here from the figures.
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
  /** A tracked website named on its own opens its keywords in the group ("always the detail"). */
  const tracked = Object.keys(group.sites).filter((host) => host !== own);
  const withWebsites = (text: string): ReactNode =>
    text.split(/((?:[a-z0-9-]+\.)+[a-z]{2,})/i).map((word, at) => (tracked.includes(word) ? <InlineLink key={at} href={groupSiteHref(siteId, group.id, word)}>{word}</InlineLink> : word));
  /** `ownPaths`: a path alone is always your page, as code words it, though a tracked website may have one at the same path. */
  const linkedWith = (ownPaths: boolean) => (text: string): ReactNode =>
    splitAddresses(text).map((part, at) => {
      if (!part.address) return ownPaths ? <Fragment key={at}>{withWebsites(part.text)}</Fragment> : part.text;
      const slash = part.text.indexOf("/");
      const named = slash > 0 ? { host: part.text.slice(0, slash), path: part.text.slice(slash) } : { host: (ownPaths ? null : hostOf.get(samePage(part.text))) ?? own, path: part.text };
      const host = Object.keys(group.sites).find((each) => each.replace(/^www\./, "").toLowerCase() === named.host.replace(/^www\./, "").toLowerCase()) ?? named.host;
      return <InlineLink key={at} href={hrefOf(host, pathOf(named.path))}>{part.text}</InlineLink>;
    });
  const linked = linkedWith(false);
  const advice = held.advice;
  if (held.steps.length || held.stand.length) return <WrittenSteps steps={held.steps} stand={held.stand} linked={linkedWith(true)} />;
  if (held.stepsIn) {
    const other = held.stepsIn;
    return (
      <SettingsCard title={t("title")}>
        <HakkenEmptyState
          icon={Network}
          title={t("elsewhereTitle", { other: other.name })}
          description={t("elsewhere", { group: group.name, other: other.name })}
          action={<Link href={`${groupHref(siteId, other.key)}#what-to-do`} className={buttonClasses("quiet")}>{t("elsewhereOpen", { other: other.name })}</Link>}
        />
      </SettingsCard>
    );
  }
  if (!advice) {
    const [title, words] = held.failed
      ? [t("failedTitle"), t("failed", { group: group.name })]
      : held.unsure
        ? [t("unsureTitle"), t("unsure", { group: group.name })]
      : held.never === "OTHER"
        ? [t("otherTitle"), t("other")]
      : held.never === "NOT_SOLD"
        ? [t("notSoldTitle"), t("notSold", { group: group.name })]
      : held.again && !held.advised
        ? [t("writingTitle"), t("writingAgain")]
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
