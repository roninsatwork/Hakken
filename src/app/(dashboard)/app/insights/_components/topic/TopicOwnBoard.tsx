"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useMutation, useQuery } from "convex/react";
import { useTranslations } from "next-intl";
import { Layers } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { SettingsCard } from "@/src/ui/components/screens/SettingsCard";
import { StepList, type Step } from "@/src/ui/components/screens/StepList";
import { Notice } from "@/src/ui/components/screens/Notice";
import { Figure, FigureRow } from "@/src/ui/components/screens/Figure";
import { ChartReadoutTable } from "@/src/ui/components/charts/ChartReadoutTable";
import { SiteBarChart } from "@/src/ui/components/charts/SiteCharts";
import HakkenEmptyState from "@/src/ui/components/feedback/HakkenEmptyState";
import { TopicChartCard } from "../TopicChartCard";
import { fmt } from "../TopicCells";
import { sitePageHref, topicPartHref } from "../topicHrefs";
import { DetailHeader } from "@/src/ui/components/screens/PageHeader";
import { useTopicHeader, type TopicReady } from "./TopicScreen";
import { TopicsSees, useTopicLinks } from "../TopicsSees";
import { topicEyeData } from "../topicsEye";
import { TOPICS_MEASURED } from "@/convex/utils/topicCounts";
import { KEYLESS, InlineLink, OfWords, useGoogleChecked, useNamed } from "./TopicBits";
import { PART_KEYS, knownPages, linkRows, namedPage, ownPart, partShare, pathOf, splitAddresses, type KeywordRow } from "./topicPageData";

/**
 * A topic's own page (the Topics canvas's `GatheredTopicPage`, 9 December 2026): the figures, the five parts of
 * topical authority for a measured topic, and the brief for the topic's one page. Every topic about the business has a
 * brief, written the first time its page opens (Anthony, 9 December 2026: "Yes i want this").
 */
export function TopicOwnBoard({ ready }: { ready: TopicReady }) {
  const header = useTopicHeader("topic", ready);
  const rows = useQuery(api.topicScreens.topicKeywordRows, { siteId: ready.siteId, topicKey: ready.topicKey });
  const part = useTranslations("insights.topics.topic.parts");
  const t = useTranslations("insights.topics.topic.states");
  const eyeLinks = useTopicLinks(ready.siteId, ready.topicKey, ready.detail.topic.name);
  // next-intl keeps `part` the same function while the language stays, so the eye's figures stay put between draws.
  const eyeData = useMemo(() => topicEyeData(ready.detail, ready.model, (key) => part(key)), [ready.detail, ready.model, part]);
  const { measured, name } = ready.detail.topic;
  return (
    <>
      <TopicsSees screen="insights.topic" siteId={ready.siteId} data={eyeData} links={eyeLinks} />
      <DetailHeader {...header} />
      {rows !== undefined && (
        <>
          <TopicFigures ready={ready} />
          {/* The chart sits just under the hero boxes, never at the bottom (Anthony, 6 December 2026). */}
          {measured ? <FiveParts ready={ready} /> : <Notice>{t("unmeasured", { topic: name, count: TOPICS_MEASURED })}</Notice>}
          {/* The eye's steps open the brief by this anchor (useTopicLinks). */}
          <div id="what-to-do">
            <TopicBrief ready={ready} rows={rows} />
          </div>
        </>
      )}
    </>
  );
}

function TopicFigures({ ready }: { ready: TopicReady }) {
  const t = useTranslations("insights.topics.topic");
  const { detail, siteId, topicKey } = ready;
  const yours = ownPart(detail);
  const links = yours ? linkRows(yours) : [];
  const ranked = detail.topic.sites[0]?.ranked ?? 0;
  const google = useGoogleChecked(ready);
  const notAllIn = !!google && google.checked < google.keywords;
  // Shown once there is a figure: a box with a dash says nothing (Anthony, 9 December 2026). A topic outside the full
  // check has no parts measured, so only its keywords.
  const aiHeld = !!yours?.ai?.[1];
  const linksHeld = detail.topic.measured && !!yours;
  return (
    <FigureRow columns={(2 + Number(linksHeld) + Number(aiHeld)) as 2 | 3 | 4}>
      <Figure emphasis label={t("page.keywordsYouRankFor")} value={t("of", { count: fmt(ranked), total: fmt(detail.topic.keywords) })} href={topicPartHref(siteId, topicKey, "keywords")} />
      <Figure label={t("page.missingKeywords")} value={fmt(detail.topic.missing)} href={topicPartHref(siteId, topicKey, "missing")} detail={t("page.missingSearched", { volume: fmt(detail.topic.missingVolume) })} />
      {linksHeld ? <Figure label={t("page.noLinksIn")} value={t("of", { count: fmt(links.filter((row) => row.linksIn === 0).length), total: fmt(links.length) })} href={`${topicPartHref(siteId, topicKey, "links")}?show=noIn#links`} /> : null}
      {aiHeld ? <Figure label={t("page.aiQuotingYou")} value={<OfWords part={yours?.ai} />} href={`${topicPartHref(siteId, topicKey, "ai-overviews")}?show=you#overviews`} detail={notAllIn ? t("page.googleNotAllIn") : undefined} /> : null}
    </FigureRow>
  );
}

/** The five parts, you beside each tracked website, each as a share with its count on hover. */
function FiveParts({ ready }: { ready: TopicReady }) {
  const t = useTranslations("insights.topics.topic.parts");
  const tt = useTranslations("insights.topics.topic");
  const named = useNamed(ready.own);
  const { detail, hosts, colour } = ready;
  const partOf = (host: string) => detail.parts.find((part) => part.host === host);
  const year = detail.build.month.slice(0, 4);
  const data = PART_KEYS.map((key) => ({ label: t(key), key, ...Object.fromEntries(hosts.map((host, at) => [`s${at}`, partShare(partOf(host)?.[key])])) }));
  return (
    <TopicChartCard tracked title={t("title")} hint={t("hint")} exportName={`${ready.own}-${ready.topicKey}-five-parts`} enoughData>
      <div className={KEYLESS}>
        <SiteBarChart
          data={data}
          named
          series={hosts.map((host, at) => ({ key: `s${at}`, name: named(host), colour: colour[host] }))}
          formatScale={(value) => `${value}%`}
          readout={({ row, heading }) => {
            const key = row.key as (typeof PART_KEYS)[number];
            const missing = hosts.some((host) => partShare(partOf(host)?.[key]) === null);
            return (
              <ChartReadoutTable
                heading={heading}
                note={missing ? `${t(`${key}Says`, { year })}. ${t("notMeasured")}` : t(`${key}Says`, { year })}
                columns={[{ key: "count", label: t("count") }, { key: "share", label: t("share") }]}
                rows={hosts.map((host) => {
                  const part = partOf(host)?.[key];
                  const share = partShare(part);
                  return {
                    key: host,
                    name: named(host),
                    colour: colour[host],
                    cells: {
                      count: part?.[1] ? { text: tt("of", { count: fmt(part[0] ?? 0), total: fmt(part[1]) }) } : { text: "–", quiet: true },
                      share: share === null ? { text: "–", quiet: true } : { text: `${share}%` },
                    },
                  };
                })}
              />
            );
          }}
        />
      </div>
    </TopicChartCard>
  );
}

/**
 * The brief for the topic's one page, as steps, each opening to its paragraphs. A brief not written yet is asked for as
 * the page opens, and the box says it's being written until it's saved; a topic outside the full check is planned
 * first, from what the sections saved. Every page it names opens that page (nothing hidden).
 */
function TopicBrief({ ready, rows }: { ready: TopicReady; rows: KeywordRow[] }) {
  const t = useTranslations("insights.topics.topic.brief");
  const askBrief = useMutation(api.topicBriefAsk.askBrief);
  const { detail, siteId, topicKey, own, tracked } = ready;
  const known = useMemo(() => knownPages(detail, rows), [detail, rows]);
  const [answered, setAnswered] = useState(false);
  const missing = !detail.brief;
  useEffect(() => {
    // Asked once a page opening, whatever the answer: a brief already being written isn't asked for twice (`askBrief`).
    if (!missing) return;
    let live = true;
    void Promise.resolve()
      .then(() => askBrief({ siteId, topicKey }))
      .catch(() => undefined)
      .finally(() => { if (live) setAnswered(true); });
    return () => { live = false; };
  }, [missing, askBrief, siteId, topicKey]);
  const fresh = detail.page?.isNew ? detail.page.path : null;
  const linked = (text: string): ReactNode =>
    splitAddresses(text).map((part, at) => {
      if (!part.address) return part.text;
      const page = namedPage(part.text, { own, tracked, fresh, ...known });
      return page ? <InlineLink key={at} href={sitePageHref(siteId, topicKey, page.host, pathOf(page.path))}>{part.text}</InlineLink> : part.text;
    });
  const title = !detail.page ? t("titleNoPage", { topic: detail.topic.name }) : detail.page.isNew ? t("titleNew", { path: detail.page.path }) : t("title", { path: detail.page.path });
  if (!detail.brief) {
    const writing = detail.briefWriting || !answered;
    return (
      <SettingsCard title={title}>
        {writing
          ? <HakkenEmptyState icon={Layers} title={t("writingTitle")} description={t("writing")} />
          : <HakkenEmptyState icon={Layers} title={t("failedTitle")} description={t("failed")} />}
      </SettingsCard>
    );
  }
  // A heading naming a page opens it, as its paragraphs do (Anthony, 6 December 2026: "always the detail").
  const steps: Step[] = detail.brief.steps.map((step) => ({ title: step.title, heading: splitAddresses(step.title).some((part) => part.address) ? linked(step.title) : undefined, body: step.paragraphs.map(linked) }));
  return (
    <SettingsCard title={title}>
      <StepList steps={steps} />
    </SettingsCard>
  );
}
