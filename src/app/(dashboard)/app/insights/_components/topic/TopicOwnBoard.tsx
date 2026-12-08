"use client";

import { useMemo, useState, type ReactNode } from "react";
import { useQuery } from "convex/react";
import { useTranslations } from "next-intl";
import { Network } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { wordStartMatcher } from "@/convex/utils/wordStarts";
import { StatusLabel } from "@/src/ui/components/screens/StatusLabel";
import { FromToGrid } from "@/src/ui/components/screens/FromToGrid";
import { SettingsCard } from "@/src/ui/components/screens/SettingsCard";
import { StepList, type Step } from "@/src/ui/components/screens/StepList";
import { DataTable } from "@/src/ui/components/screens/DataTable";
import { TableBar } from "@/src/ui/components/screens/TableBar";
import { TickSelect } from "@/src/ui/components/screens/TickSelect";
import { Figure, FigureRow } from "@/src/ui/components/screens/Figure";
import { ChartReadoutTable } from "@/src/ui/components/charts/ChartReadoutTable";
import { SiteBarChart } from "@/src/ui/components/charts/SiteCharts";
import HakkenEmptyState from "@/src/ui/components/feedback/HakkenEmptyState";
import { RecordLinkCell } from "@/src/app/(dashboard)/app/sites/_components/SiteCells";
import { TopicChartCard } from "../TopicChartCard";
import { useSiteSearch } from "@/src/app/(dashboard)/app/sites/_components/useSiteParam";
import { HeadingHint, NARROW, fmt, mono, quietDash } from "../TopicCells";
import { sitePageHref, sitePagesHref, subtopicHref, topicPartHref } from "../topicHrefs";
import { DetailHeader } from "@/src/ui/components/screens/PageHeader";
import { useTopicHeader, type TopicReady } from "./TopicScreen";
import { TopicsSees, useTopicLinks } from "../TopicsSees";
import { topicEyeData } from "../topicsEye";
import { KEYLESS, InlineLink, OfWords, useGoogleChecked, useNamed } from "./TopicBits";
import {
  PART_KEYS, PRIORITIES, PRIORITY_TONE, knownPages, linkRows, namedPage, ownPart, partShare, pathOf, planRows, splitAddresses, subtopicCover,
  type KeywordRow, type PlanRow, type Priority,
} from "./topicPageData";

/**
 * A measured topic's own page (the Topics canvas's `GatheredTopicPage`, signed off on 6 December 2026): four figures,
 * the seven parts of topical authority, who covers each subtopic, what to do as the Topical Authority specialist wrote
 * it, and the pages you need.
 */
export function TopicOwnBoard({ ready }: { ready: TopicReady }) {
  const header = useTopicHeader("topic", ready);
  const rows = useQuery(api.topicScreens.topicKeywordRows, { siteId: ready.siteId, topicKey: ready.topicKey });
  const part = useTranslations("insights.topics.topic.parts");
  const eyeLinks = useTopicLinks(ready.siteId, ready.topicKey, ready.detail.topic.name);
  // next-intl keeps `part` the same function while the language stays, so the eye's figures stay put between draws.
  const eyeData = useMemo(() => topicEyeData(ready.detail, ready.model, (key) => part(key)), [ready.detail, ready.model, part]);
  return (
    <>
      <TopicsSees screen="insights.topic" siteId={ready.siteId} data={eyeData} links={eyeLinks} />
      <DetailHeader {...header} />
      {rows !== undefined && <Board ready={ready} rows={rows} />}
    </>
  );
}

function Board({ ready, rows }: { ready: TopicReady; rows: KeywordRow[] }) {
  const plan = useMemo(() => planRows(ready.detail, rows), [ready.detail, rows]);
  return (
    <>
      <TopicFigures ready={ready} />
      {/* The chart sits just under the hero boxes, never at the bottom (Anthony, 6 December 2026). */}
      <SevenParts ready={ready} />
      <Coverage ready={ready} rows={rows} />
      {/* The eye's steps open What to do here by this anchor (useTopicLinks): the eye says where the topic stands, and the advice is this box's. */}
      <div id="what-to-do">
        <WhatToDo ready={ready} rows={rows} plan={plan} />
      </div>
      {plan.length ? <PagesYouNeed ready={ready} plan={plan} /> : null}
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
  return (
    <FigureRow columns={4}>
      <Figure emphasis label={t("page.subtopicsOnPageOne")} value={<OfWords part={yours?.coverage} />} href="#subtopics" />
      <Figure label={t("page.keywordsYouRankFor")} value={t("of", { count: fmt(ranked), total: fmt(detail.topic.keywords) })} href={topicPartHref(siteId, topicKey, "keywords")} />
      <Figure label={t("page.noLinksIn")} value={t("of", { count: fmt(links.filter((row) => row.linksIn === 0).length), total: fmt(links.length) })} href={`${topicPartHref(siteId, topicKey, "links")}?show=noIn#links`} />
      <Figure label={t("page.aiQuotingYou")} value={<OfWords part={yours?.ai} />} href={`${topicPartHref(siteId, topicKey, "ai-overviews")}?show=you#overviews`} detail={notAllIn ? t("page.googleNotAllIn") : undefined} />
    </FigureRow>
  );
}

/** The seven parts, you beside each tracked website, each as a share with its count on hover. */
function SevenParts({ ready }: { ready: TopicReady }) {
  const t = useTranslations("insights.topics.topic.parts");
  const tt = useTranslations("insights.topics.topic");
  const named = useNamed(ready.own);
  const { detail, hosts, colour } = ready;
  const partOf = (host: string) => detail.parts.find((part) => part.host === host);
  const year = detail.build.month.slice(0, 4);
  const data = PART_KEYS.map((key) => ({ label: t(key), key, ...Object.fromEntries(hosts.map((host, at) => [`s${at}`, partShare(partOf(host)?.[key])])) }));
  return (
    <TopicChartCard tracked title={t("title")} hint={t("hint")} exportName={`${ready.own}-${ready.topicKey}-seven-parts`} enoughData>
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
 * Who covers each subtopic: a row a subtopic, a column a website, each square its keywords on page one. Pointing at a
 * square lists every website for its subtopic, in the readout the seven parts use just above (Way 3 on the Topics
 * canvas, 7 December 2026).
 */
function Coverage({ ready, rows }: { ready: TopicReady; rows: KeywordRow[] }) {
  const t = useTranslations("insights.topics.topic.coverage");
  const tt = useTranslations("insights.topics.topic");
  const named = useNamed(ready.own);
  const { detail, hosts, colour, siteId, topicKey } = ready;
  const covers = useMemo(() => subtopicCover(detail, rows), [detail, rows]);
  const byKey = new Map(covers.map((cover) => [cover.key, cover]));
  const siteAt = (host: string) => detail.build.sites.findIndex((site) => site.host === host);
  return (
    <div id="subtopics">
      <TopicChartCard tracked title={t("title")} hint={t("hint")} exportName={`${ready.own}-${topicKey}-subtopics`} enoughData>
        <FromToGrid
          rows={covers.map((cover) => ({ key: cover.key, label: cover.name, href: subtopicHref(siteId, topicKey, cover.key) }))}
          columns={hosts.map((host) => ({ key: host, label: named(host), href: sitePagesHref(siteId, topicKey, host) }))}
          cell={(key, host) => {
            const cover = byKey.get(key);
            const at = siteAt(host);
            if (!cover || at < 0) return null;
            const count = cover.top10[at] ?? 0;
            const page = cover.page[at];
            const words = { host, count: fmt(count), total: fmt(cover.keywords), subtopic: cover.name };
            return {
              count,
              text: fmt(count),
              label: page ? t("cellPage", { ...words, page }) : t("cell", words),
              colour: colour[host],
              href: subtopicHref(siteId, topicKey, key),
            };
          }}
          readout={(key) => {
            const cover = byKey.get(key);
            if (!cover) return null;
            return (
              <ChartReadoutTable
                heading={cover.name}
                note={t("keywords", { count: cover.keywords })}
                columns={[{ key: "onPageOne", label: t("onPageOne"), tone: "band" }, { key: "page", label: t("page") }]}
                rows={hosts.map((host) => {
                  const at = siteAt(host);
                  const count = at < 0 ? 0 : cover.top10[at] ?? 0;
                  const page = at < 0 ? null : cover.page[at];
                  return {
                    key: host,
                    name: named(host),
                    colour: colour[host],
                    cells: {
                      onPageOne: count ? { text: tt("of", { count: fmt(count), total: fmt(cover.keywords) }) } : { text: "–", quiet: true },
                      page: page ? { text: page } : { text: "–", quiet: true },
                    },
                  };
                })}
              />
            );
          }}
          legend={[]}
        />
      </TopicChartCard>
    </div>
  );
}

/**
 * What to do, as the Topical Authority specialist wrote it: where the website stands, then a step a change, each
 * opening to its paragraphs. Every page it names opens that page (nothing hidden).
 */
function WhatToDo({ ready, rows, plan }: { ready: TopicReady; rows: KeywordRow[]; plan: PlanRow[] }) {
  const t = useTranslations("insights.topics.topic.advice");
  const { detail, siteId, topicKey, own, tracked } = ready;
  const known = useMemo(() => knownPages(detail, rows), [detail, rows]);
  const linked = (text: string): ReactNode =>
    splitAddresses(text).map((part, at) => {
      if (!part.address) return part.text;
      const page = namedPage(part.text, { own, tracked, plan, ...known });
      const href = "brief" in page ? subtopicHref(siteId, topicKey, page.brief) : sitePageHref(siteId, topicKey, page.host, pathOf(page.path));
      return <InlineLink key={at} href={href}>{part.text}</InlineLink>;
    });
  const advice = detail.advice;
  if (!advice) {
    return (
      <SettingsCard title={t("title")}>
        {detail.adviceFailed
          ? <HakkenEmptyState icon={Network} title={t("failedTitle")} description={t("failed", { topic: detail.topic.name })} />
          : <HakkenEmptyState icon={Network} title={t("writingTitle")} description={t("writing", { topic: detail.topic.name })} />}
      </SettingsCard>
    );
  }
  // A heading naming a page opens it, as its paragraphs do (Anthony, 6 December 2026: "always the detail").
  const steps: Step[] = advice.steps.map((step) => ({ title: step.title, heading: splitAddresses(step.title).some((part) => part.address) ? linked(step.title) : undefined, body: step.paragraphs.map(linked) }));
  return (
    <SettingsCard title={t("title")}>
      {advice.stand.length ? (
        <div className="flex max-w-3xl flex-col gap-3 pb-3 text-[13px] leading-relaxed text-foreground/80">
          {advice.stand.map((paragraph, at) => <p key={at}>{linked(paragraph)}</p>)}
        </div>
      ) : null}
      <StepList steps={steps} />
    </SettingsCard>
  );
}

/** The pages you need: a page a row, from your main page to new ones, each against the tracked website's page. */
function PagesYouNeed({ ready, plan }: { ready: TopicReady; plan: PlanRow[] }) {
  const t = useTranslations("insights.topics.topic.plan");
  const { siteId, topicKey, own } = ready;
  const [ticked, setTicked] = useState<string[]>([...PRIORITIES]);
  const [search, setSearch, settled] = useSiteSearch("pages");
  const matches = wordStartMatcher(settled.toLowerCase());
  const rows = plan.filter((row) => ticked.includes(row.priority) && (!matches || matches(row.target) || matches(row.path.replace(/[/-]/g, " "))));
  const briefOf = (row: PlanRow) => (row.subtopicKey ? subtopicHref(siteId, topicKey, row.subtopicKey) : sitePageHref(siteId, topicKey, own, row.path));
  return (
    <DataTable
      rows={rows}
      rowKey={(row) => row.id}
      search={{ value: search, onChange: setSearch, placeholder: t("search") }}
      filters={<TickSelect align="end" changed={false} label={t("priority")} everyWord={t("everyPriority")} choices={PRIORITIES.map((priority) => ({ key: priority, label: t(priority) }))} ticked={ticked} onChange={setTicked} />}
      cardHeader={<TableBar footer={{ isLoading: false, totalCount: rows.length }} noun="pages" title={t("title")} description={t("description")} />}
      empty={{ icon: <Network className="h-8 w-8 text-muted/30" />, label: t("none") }}
      columns={[
        { key: "target", header: <HeadingHint words={t("target")} hover={t("targetHover")} />, className: "w-[24%] max-w-0 min-w-[160px]", cell: (row) => <RecordLinkCell cut href={briefOf(row)}>{row.target}</RecordLinkCell> },
        { key: "change", header: <HeadingHint words={t("change")} hover={t("changeHover")} />, className: NARROW, cell: (row) => <StatusLabel tone={row.kind === "NEW" ? "info" : "neutral"}>{t(row.kind)}</StatusLabel> },
        { key: "url", header: <HeadingHint words={t("address")} hover={t("addressHover")} />, className: "w-[26%] max-w-0", cell: (row) => <RecordLinkCell cut href={row.kind === "NEW" ? briefOf(row) : sitePageHref(siteId, topicKey, own, row.path)}>{row.path}</RecordLinkCell> },
        {
          key: "theirs",
          header: <HeadingHint words={t("theirs")} hover={t("theirsHover")} />,
          className: "w-[28%] max-w-0",
          cell: (row) => (row.theirs
            ? <RecordLinkCell cut href={sitePageHref(siteId, topicKey, row.theirs.host, row.theirs.page)} className="text-[12px] text-info">{`${row.theirs.host}${row.theirs.page}`}</RecordLinkCell>
            : quietDash(t("noTheirs"))),
        },
        { key: "missed", header: <HeadingHint words={t("missed")} hover={t("missedHover")} />, align: "right", className: NARROW, cell: (row) => mono(fmt(row.missed), row.missed === 0) },
        { key: "priority", header: <HeadingHint words={t("priority")} hover={t("priorityHover")} />, className: NARROW, cell: (row) => <StatusLabel tone={PRIORITY_TONE[row.priority as Priority]}>{t(row.priority)}</StatusLabel> },
      ]}
    />
  );
}
