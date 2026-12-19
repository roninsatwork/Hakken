"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation } from "convex/react";
import { ArrowRight, Plus, TextSearch } from "lucide-react";
import { useTranslations } from "next-intl";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { keywordEye } from "@/convex/utils/sees/eyeData/keywordResearch";
import { lookupSees } from "@/convex/utils/sees/research";
import { CHART_SERIES_ORANGE } from "@/src/ui/components/charts/chartPalette";
import { SiteBarChart } from "@/src/ui/components/charts/SiteCharts";
import { ChartCard } from "@/src/ui/components/screens/ChartCard";
import { CompactList } from "@/src/ui/components/screens/CompactList";
import { Figure, FigureRow } from "@/src/ui/components/screens/Figure";
import { NoFigure } from "@/src/ui/components/screens/NoFigure";
import { Notice } from "@/src/ui/components/screens/Notice";
import { DetailHeader, PagePrimaryAction } from "@/src/ui/components/screens/PageHeader";
import { Select } from "@/src/ui/components/screens/Select";
import { SettingsCard } from "@/src/ui/components/screens/SettingsCard";
import { StatusLabel } from "@/src/ui/components/screens/StatusLabel";
import { TagLabel } from "@/src/ui/components/screens/TagLabel";
import { useAdminAction } from "@/src/hooks/useAdminAction";
import { formatDate } from "@/src/lib/dates";
import { PageLinkCell } from "../../sites/_components/SiteCells";
import { monthRow } from "../../sites/_components/datedRows";
import { formatMonth, formatNumber, toCsv } from "../../sites/_components/siteFormat";
import { newListHref } from "../_components/KeywordActions";
import { LookupState } from "../_components/LookupState";
import { ResearchFrame } from "../_components/ResearchFrame";
import { ResearchSees, useResearchNames } from "../_components/ResearchSees";
import { OneLine, useCountryName } from "../_components/ResearchCells";
import { IDEA_KINDS, difficultyWord, isIntent, readableAddress } from "../_components/researchWords";
import { PAST_LOOKUPS_HREF, ideasHref, lookupHref, resultHref, useLookupOverview, type LookupOverview } from "../_components/useLookup";

/** The chart's months: the newest 12 the lookup holds, as drawn. */
const MONTHS_SHOWN = 12;
/** Google's results the page lists: the first five, as drawn. */
const TOP_SHOWN = 5;
/** "A new list" in the list picker: its own page, with the keyword carried over. */
const NEW_LIST = "new";

/**
 * A keyword's own page (board "Keyword" of keyword-research-four-pages-plan-2026-12-03.md, Option 2 of Past lookups;
 * Anthony, 2 December 2026: "this with a click through detail page", "that can add to a list"). In Keyword research's
 * frame, Past lookups lit: four boxes (search volume, keyword difficulty, search intent and where the website was on
 * Google), Add to a list, the search volume of its last 12 months, and Google's top five.
 *
 * Google's results in full, the three kinds of idea and What the AI says each open from a quiet link at the foot of the
 * page, and wear its header with the way back here. Opening this page buys nothing.
 */
export default function KeywordPage() {
  const t = useTranslations("keywordResearch.keyword");
  const tk = useTranslations("keywordResearch");
  const countryName = useCountryName();
  const names = useResearchNames();
  const lookup = useLookupOverview();
  // The lookup's layout draws the loading and not-found states.
  if (!lookup) return null;

  const country = countryName(lookup.locationCode, lookup.country);
  return (
    <ResearchFrame
      current="past"
      header={
        <DetailHeader
          back={{ label: tk("lookup.back"), href: PAST_LOOKUPS_HREF }}
          icon={<TextSearch className="h-6 w-6 text-brand" />}
          title={lookup.keyword}
          description={t("description")}
          pills={
            <>
              <TagLabel>{country}</TagLabel>
              {lookup.state === "WAITING" ? (
                <StatusLabel tone="info" icon="working">{tk("lookup.waiting")}</StatusLabel>
              ) : lookup.state === "FAILED" ? (
                <StatusLabel tone="danger">{tk("lookup.failed")}</StatusLabel>
              ) : (
                <TagLabel>{t("lookedUpOn", { day: formatDate(lookup.openedAt, { options: { day: "numeric", month: "long" } }) })}</TagLabel>
              )}
            </>
          }
        />
      }
    >
      <ResearchSees screen="overview" seen={lookupSees(lookup)} eye="keyword" data={keywordEye(lookup, names)} siteId={lookup.forWebsite?.siteId} />
      {lookup.sample ? <Notice>{tk("sample")}</Notice> : null}
      <LookupState lookup={lookup} />
      {lookup.overview ? <KeywordFigures lookup={lookup} figures={lookup.overview} /> : null}
      {lookup.canLookUp ? <AddToList lookup={lookup} /> : null}
      {lookup.overview ? <MonthsBars lookup={lookup} months={lookup.overview.monthly} /> : null}
      {lookup.top ? <TopFive lookup={lookup} /> : null}
      <MoreOnKeyword lookup={lookup} />
    </ResearchFrame>
  );
}

type Figures = NonNullable<LookupOverview["overview"]>;

/** The four boxes: search volume, keyword difficulty, search intent, and where the website was on Google. */
function KeywordFigures({ lookup, figures }: { lookup: LookupOverview; figures: Figures }) {
  const t = useTranslations("keywordResearch.keyword");
  const tk = useTranslations("keywordResearch");
  const ts = useTranslations("sites.keywordRecord.about.searchIntents");
  const forWebsite = lookup.forWebsite;
  const day = lookup.serpBoughtAt ? formatDate(lookup.serpBoughtAt, { options: { day: "numeric", month: "long" } }) : null;
  const positionDetail = !forWebsite
    ? t("positionNoWebsite")
    : forWebsite.position !== null && day
      ? t("positionDetail", { host: forWebsite.host, day })
      : forWebsite.notInTop100
        ? t("positionNotInTop100")
        : undefined;
  return (
    <FigureRow>
      <Figure
        label={t("volume")}
        value={figures.volume === null ? <NoFigure /> : formatNumber(figures.volume)}
        detail={<OneLine>{t("volumeDetail")}</OneLine>}
      />
      <Figure
        label={t("kdShort")} about={t("kd")}
        value={figures.difficulty === null ? <NoFigure /> : formatNumber(figures.difficulty)}
        detail={figures.difficulty === null ? undefined : <OneLine>{tk(`difficulty.${difficultyWord(figures.difficulty)}`)}</OneLine>}
      />
      <Figure
        label={t("intent")}
        value={isIntent(figures.intent) ? tk(`intents.${figures.intent}`) : <NoFigure />}
        detail={isIntent(figures.intent) ? <OneLine>{ts(figures.intent)}</OneLine> : undefined}
      />
      <Figure
        label={t("position")}
        value={forWebsite?.position == null ? <NoFigure /> : formatNumber(forWebsite.position)}
        detail={positionDetail ? <OneLine>{positionDetail}</OneLine> : undefined}
      />
    </FigureRow>
  );
}

/** Add to a list (board "Keyword"): pick one of the company's lists, or a new one, and add the keyword to it. */
function AddToList({ lookup }: { lookup: LookupOverview }) {
  const t = useTranslations("keywordResearch.keyword");
  const tl = useTranslations("keywordResearch.lookup");
  const router = useRouter();
  const addToList = useMutation(api.keywordResearch.addToResearchList);
  const { run, isBusy } = useAdminAction({ scope: "keyword-research-keyword" });
  const [chosen, setChosen] = useState<string>(lookup.lists[0]?.listId ?? NEW_LIST);
  const [addedTo, setAddedTo] = useState<string | null>(null);
  const add = async () => {
    if (chosen === NEW_LIST) {
      router.push(newListHref(lookup));
      return;
    }
    const list = lookup.lists.find((entry) => entry.listId === chosen);
    const outcome = await run(() => addToList({ listId: chosen as Id<"researchLists">, items: [{ keyword: lookup.keyword, locationCode: lookup.locationCode }] }), { fallbackMessage: tl("addFailed") });
    if (outcome.ok && list) setAddedTo(list.name);
  };
  const chosenName = chosen === NEW_LIST ? t("newList") : lookup.lists.find((entry) => entry.listId === chosen)?.name ?? "";
  return (
    <SettingsCard title={t("addToList")}>
      <div className="flex flex-wrap items-center gap-3">
        <Select
          aria-label={t("list")}
          value={chosen}
          onChange={(next) => {
            setChosen(next);
            setAddedTo(null);
          }}
          chip={{ label: t("list"), choice: chosenName, changed: false }}
        >
          {lookup.lists.map((list) => <option key={list.listId} value={list.listId}>{list.name}</option>)}
          <option value={NEW_LIST}>{t("newList")}</option>
        </Select>
        <PagePrimaryAction icon={<Plus className="h-4 w-4" />} disabled={isBusy()} onClick={() => void add()}>{t("add")}</PagePrimaryAction>
        {addedTo ? <StatusLabel tone="success">{tl("addedTo", { list: addedTo })}</StatusLabel> : null}
      </div>
      <p className="text-[12px] text-muted">{t("addNote")}</p>
    </SettingsCard>
  );
}

/** Search volume each month: a bar a month for the newest 12 months the lookup holds, every month whole. */
function MonthsBars({ lookup, months }: { lookup: LookupOverview; months: Figures["monthly"] }) {
  const t = useTranslations("keywordResearch.keyword");
  const shown = months.slice(-MONTHS_SHOWN);
  const rows = shown.map((point) => monthRow(point.month, { volume: point.volume }));
  const first = shown[0]?.month;
  const last = shown[shown.length - 1]?.month;
  return (
    <ChartCard
      title={t("monthsTitle")}
      hint={first && last ? t("monthsHint", { from: formatMonth(first), to: formatMonth(last) }) : undefined}
      exportName={`${lookup.keyword.replace(/\s+/g, "-")}-search-volume`}
      csv={() => toCsv([t("month"), t("volume")], shown.map((point) => [point.month, point.volume]))}
      enoughData={rows.length > 0}
      // How often the whole country searches it, a figure bought a month at a time: no day to set against another.
      updates="checks"
    >
      <SiteBarChart data={rows} height={240} series={[{ key: "volume", name: t("volume"), colour: CHART_SERIES_ORANGE }]} />
    </ChartCard>
  );
}

/**
 * Google's top five: the pages Google showed first, each by its address, opening its own screen as Google's results do
 * (16 December 2026, as every screen names a page). Its title is said on hover.
 */
function TopFive({ lookup }: { lookup: LookupOverview }) {
  const t = useTranslations("keywordResearch.keyword");
  const tc = useTranslations("keywordResearch.columns");
  const day = lookup.serpBoughtAt ? formatDate(lookup.serpBoughtAt, { options: { day: "numeric", month: "long" } }) : null;
  return (
    <ChartCard title={t("topFive")} hint={day ? t("topFiveHint", { day }) : undefined}>
      <CompactList
        rows={(lookup.top ?? []).slice(0, TOP_SHOWN)}
        rowKey={(row) => `${row.position}-${row.url}`}
        searchText={(row) => `${row.url} ${row.title ?? ""}`}
        empty={t("noResults")}
        columns={[
          { key: "position", header: tc("position"), className: "w-[200px]", cell: (row) => <span className="font-mono text-[12px] tabular-nums text-foreground">{row.position}</span> },
          { key: "page", header: tc("page"), className: "max-w-0", cell: (row) => <PageLinkCell href={resultHref(lookup.lookupId, row.position)} page={readableAddress(row.url)} title={row.title} /> },
        ]}
      />
    </ChartCard>
  );
}

/**
 * The keyword's other pages (Anthony, 3 December 2026: "just build it", of the boards drawn three ways): Google's results in
 * full, a page for each kind of idea and What the AI says, as quiet links at the foot of the page.
 */
function MoreOnKeyword({ lookup }: { lookup: LookupOverview }) {
  const t = useTranslations("keywordResearch.keyword");
  const tl = useTranslations("keywordResearch.lookup");
  const links = [
    { href: lookupHref(lookup.lookupId, "results"), label: tl("results") },
    ...IDEA_KINDS.map(({ key }) => ({ href: ideasHref(lookup.lookupId, key), label: tl(`ideaKinds.${key}`) })),
    { href: lookupHref(lookup.lookupId, "ai"), label: tl("ai") },
  ];
  return (
    <nav aria-label={t("more")} className="flex flex-wrap items-center gap-x-5 gap-y-2 text-[13px]">
      <span className="text-muted">{t("more")}</span>
      {links.map((link) => (
        <Link key={link.href} href={link.href} className="inline-flex items-center gap-1.5 text-secondary hover:text-foreground">
          {link.label}
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      ))}
    </nav>
  );
}
