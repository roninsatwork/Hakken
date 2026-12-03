"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { useMutation, useQuery } from "convex/react";
import { Lightbulb } from "lucide-react";
import { useTranslations } from "next-intl";
import { api } from "@/convex/_generated/api";
import { wordStartMatcher } from "@/convex/utils/wordStarts";
import { ideasSees } from "@/convex/utils/sees/research";
import { useAdminAction } from "@/src/hooks/useAdminAction";
import { Checkbox } from "@/src/ui/components/screens/Checkbox";
import { DataTable, type DataTableColumn } from "@/src/ui/components/screens/DataTable";
import { Figure, FigureRow } from "@/src/ui/components/screens/Figure";
import { NoFigure } from "@/src/ui/components/screens/NoFigure";
import { Notice } from "@/src/ui/components/screens/Notice";
import { DetailHeader } from "@/src/ui/components/screens/PageHeader";
import { StatusLabel } from "@/src/ui/components/screens/StatusLabel";
import { TableBar } from "@/src/ui/components/screens/TableBar";
import { TagLabel } from "@/src/ui/components/screens/TagLabel";
import { TickSelect } from "@/src/ui/components/screens/TickSelect";
import { CUT_COLUMN, ExternalUrlCell, PositionCell } from "../../../sites/_components/SiteCells";
import { ListDownload } from "../../../sites/_components/SiteDownloads";
import { formatNumber } from "../../../sites/_components/siteFormat";
import { useSitePager } from "../../../sites/_components/useSitePagedTable";
import { useSiteParam, useSiteSearch } from "../../../sites/_components/useSiteParam";
import { useSiteSortedList, type SiteSortColumns } from "../../../sites/_components/useSiteSort";
import { AddTickedToList, KeywordOpener, useOpenKeyword } from "../../_components/KeywordActions";
import { KeywordPills, headerDay, keywordBack } from "../../_components/KeywordPills";
import { ResearchFrame } from "../../_components/ResearchFrame";
import { LookupState } from "../../_components/LookupState";
import { DifficultyCell, FigureCell, IntentWord, OneLine, useProblemWords } from "../../_components/ResearchCells";
import { ResearchSees } from "../../_components/ResearchSees";
import {
  DIFFICULTY_BANDS,
  IDEA_KEYS,
  INTENTS,
  ideaKindOf,
  isIntent,
  pathOf,
  type DifficultyBand,
  type IdeaKey,
} from "../../_components/researchWords";
import { useLookupId, useLookupIdeas, useLookupOverview, type LookupIdeas } from "../../_components/useLookup";

type Row = LookupIdeas["rows"][number];

/**
 * The most searched first, as it opens; a keyword A to Z; the easiest; the best position. No cost per click, nor its
 * sort or column in the download (Anthony, 2026-11-03, on every guessed money figure: "Yes, all of it"): it is our data
 * supplier's guess at what advertisers pay. It stays in what is stored.
 */
const SORTS: SiteSortColumns<Row, "keyword" | "volume" | "difficulty" | "intent" | "position"> = {
  keyword: { value: (row) => row.keyword, first: "asc" },
  volume: { value: (row) => row.volume, first: "desc" },
  difficulty: { value: (row) => row.difficulty, first: "asc" },
  intent: { value: (row) => row.intent, first: "asc" },
  position: { value: (row) => row.position, first: "asc" },
};
const keywordOf = (row: Row) => row.keyword;
/** "Easy to reach": the easy band's top, as the KD tick list draws it. */
const EASY_BELOW = DIFFICULTY_BANDS.easy[1] + 1;
const BANDS = Object.keys(DIFFICULTY_BANDS) as DifficultyBand[];
const YOU_CHOICES = ["ranks", "not"] as const;
/** An idea's band, or null where its difficulty isn't known: it shows while every band is ticked. */
const bandOf = (difficulty: number | null): DifficultyBand | null =>
  difficulty === null ? null : BANDS.find((band) => difficulty >= DIFFICULTY_BANDS[band][0] && difficulty <= DIFFICULTY_BANDS[band][1]) ?? null;

/**
 * A page for each kind of keyword idea (board Ideas2 of keyword-research-four-pages-plan-2026-12-03.md; Anthony, 3
 * December 2026: "just build it"): Matching terms, Questions or Also rank for, the kind in the address, each opened from
 * the keyword's own page. In the keyword's header, four boxes (how many ideas, their search volume added up, how many
 * are easy to reach and how many the website ranks for), then the ideas with their figures and where the website stands
 * for each. Opening the page buys what is not held (`openIdeas`), and the table fills in as it arrives. Tick ideas to
 * add them to a research list; open one to look it up, at the usual cost.
 */
export default function LookupIdeasPage() {
  const t = useTranslations("keywordResearch.ideas");
  const tk = useTranslations("keywordResearch");
  const tc = useTranslations("keywordResearch.columns");
  const tp = useTranslations("keywordResearch.page");
  const problemWords = useProblemWords();
  const pathname = usePathname();
  const lookupId = useLookupId();
  const lookup = useLookupOverview();
  const [key] = useSiteParam<IdeaKey>("kind", "terms", IDEA_KEYS);
  const kind = ideaKindOf(key);
  const ideas = useLookupIdeas(kind);
  // The other two kinds, for "Out of 230 keyword ideas": reading them buys nothing.
  const terms = useLookupIdeas("TERMS");
  const questions = useLookupIdeas("QUESTIONS");
  const also = useLookupIdeas("ALSO_RANK");
  const setup = useQuery(api.keywordResearch.researchSetup, {});
  const openIdeas = useMutation(api.keywordResearchIdeas.openIdeas);
  const { run } = useAdminAction({ scope: "keyword-research-ideas" });
  const [search, setSearch, settled] = useSiteSearch();
  const [intentsLeftOut, setIntentsLeftOut] = useState<string[]>([]);
  const [bandsLeftOut, setBandsLeftOut] = useState<string[]>([]);
  const [youLeftOut, setYouLeftOut] = useState<string[]>([]);
  const [ticked, setTicked] = useState<ReadonlySet<string>>(new Set());
  const [done, setDone] = useState<string | null>(null);
  const opener = useOpenKeyword({ locationCode: lookup?.locationCode ?? 0, siteId: lookup?.forWebsite?.siteId ?? null });

  // Opened: what is not held and fresh is bought, once a visit. A read-only account buys nothing.
  const opened = useRef<string | null>(null);
  const ready = lookup?.state === "READY" && lookup.canLookUp;
  useEffect(() => {
    if (!ready || opened.current === lookupId) return;
    opened.current = lookupId;
    void run(() => openIdeas({ lookupId }), { fallbackMessage: t("openFailed") });
  }, [ready, lookupId, openIdeas, run, t]);

  const matches = wordStartMatcher(settled.toLowerCase());
  const host = ideas?.host ?? null;
  const found = ideas?.rows.filter((row) => {
    if (matches && !matches(row.keyword)) return false;
    if (intentsLeftOut.includes(isIntent(row.intent) ? row.intent : "")) return false;
    const band = bandOf(row.difficulty);
    if (bandsLeftOut.length > 0 && (band === null || bandsLeftOut.includes(band))) return false;
    if (host && youLeftOut.includes(row.position === null ? "not" : "ranks")) return false;
    return true;
  });
  const { rows: sorted, tableSort } = useSiteSortedList(found, SORTS, { opening: "volume", name: keywordOf });
  const paged = useSitePager(sorted);
  if (!lookup) return null;

  const canLookUp = lookup.canLookUp;
  const rows = ideas?.rows ?? [];
  const total = ideas?.counts[kind] ?? null;
  const allIdeas = [terms, questions, also].reduce((sum, held) => sum + (held?.rows.length ?? 0), 0);
  const tickedNow = rows.filter((row) => ticked.has(row.keyword)).map(keywordOf);
  const onPage = paged.pageRows ?? [];
  const allTicked = onPage.length > 0 && onPage.every((row) => ticked.has(row.keyword));
  const place = { locationCode: lookup.locationCode, siteId: lookup.forWebsite?.siteId ?? null };
  const tick = (keywords: string[], next: boolean) => {
    setDone(null);
    setTicked((before) => {
      const after = new Set(before);
      for (const keyword of keywords) {
        if (next) after.add(keyword);
        else after.delete(keyword);
      }
      return after;
    });
  };
  // Only someone who can look up buys anything by opening the page, so only they are told what it costs.
  const note = setup && canLookUp ? t("note", { credits: setup.creditsPerKeyword, days: setup.limits.reuseDays }) : undefined;

  const columns: DataTableColumn<Row>[] = [
    ...(canLookUp
      ? [{
          key: "tick",
          header: <Checkbox label={t("tickPage")} labelHidden checked={allTicked} disabled={onPage.length === 0} onChange={(next) => tick(onPage.map(keywordOf), next)} />,
          className: "w-11",
          cell: (row: Row) => <Checkbox label={t("tick", { keyword: row.keyword })} labelHidden checked={ticked.has(row.keyword)} onChange={(next) => tick([row.keyword], next)} />,
        }]
      : []),
    {
      key: "keyword",
      header: tc("keyword"),
      sortable: true,
      className: `${CUT_COLUMN.first} min-w-[160px]`,
      cell: (row) => <KeywordOpener keyword={row.keyword} canLookUp={canLookUp} opener={opener} />,
    },
    { key: "volume", header: <span title={tc("volumeHover")}>{tc("volume")}</span>, align: "right", sortable: true, cell: (row) => <FigureCell value={row.volume} /> },
    { key: "difficulty", header: <span title={tc("kdHover")}>{tc("kd")}</span>, align: "right", sortable: true, cell: (row) => <DifficultyCell value={row.difficulty} /> },
    { key: "intent", header: <span title={t("intentHover")}>{tc("intent")}</span>, sortable: true, cell: (row) => <IntentWord intent={row.intent} /> },
    {
      key: "position",
      header: <span title={host ? t("positionHover", { host }) : undefined}>{tc("position")}</span>,
      align: "right",
      sortable: true,
      cell: (row) => (row.position === null ? <NoFigure /> : <PositionCell position={row.position} />),
    },
    {
      key: "page",
      header: <span title={host ? t("pageHover", { host }) : undefined}>{t("page")}</span>,
      className: CUT_COLUMN.second,
      cell: (row) => (row.page ? <ExternalUrlCell url={row.page} label={pathOf(row.page)} cut /> : <NoFigure />),
    },
  ];

  return (
    <ResearchFrame
      current="past"
      header={
        <DetailHeader
          back={keywordBack(lookup)}
          icon={<Lightbulb className="h-6 w-6 text-brand" />}
          title={t(`kinds.${key}.title`)}
          description={
            key === "terms" && total !== null && total > rows.length && rows.length > 0
              ? t("kinds.terms.descriptionBought", { keyword: lookup.keyword, total: formatNumber(total) })
              : t(`kinds.${key}.description`, { keyword: lookup.keyword })
          }
          pills={<><KeywordPills lookup={lookup} />{ideas?.boughtAt ? <TagLabel>{tp("checkedOn", { day: headerDay(ideas.boughtAt) })}</TagLabel> : null}</>}
        />
      }
    >
      <ResearchSees screen="ideas" seen={ideas ? ideasSees(ideas) : ideas} />
      {ideas?.sample ? <Notice>{tk("sample")}</Notice> : null}
      {lookup.state !== "READY" ? <LookupState lookup={lookup} /> : null}
      {ideas?.state === "WAITING" ? <Notice>{t("waiting")}</Notice> : null}
      {ideas?.state === "FAILED" ? <Notice tone="warning">{problemWords(ideas.problem, t("failed"))}</Notice> : null}

      {ideas ? (
        <FigureRow>
          <Figure
            label={t(`kinds.${key}.title`)}
            value={formatNumber(rows.length)}
            detail={<OneLine>{t("countDetail", { all: formatNumber(allIdeas) })}</OneLine>}
          />
          <Figure
            label={t("volume")}
            value={rows.length > 0 ? formatNumber(rows.reduce((sum, row) => sum + (row.volume ?? 0), 0)) : <NoFigure />}
            detail={<OneLine>{t("volumeDetail")}</OneLine>}
          />
          <Figure
            label={t("easy")}
            value={formatNumber(rows.filter((row) => row.difficulty !== null && row.difficulty < EASY_BELOW).length)}
            detail={<OneLine>{t("easyDetail")}</OneLine>}
          />
          <Figure
            label={t("ranks")}
            value={host ? formatNumber(rows.filter((row) => row.position !== null).length) : <NoFigure />}
            detail={<OneLine>{host ? t("ranksDetail") : t("noWebsite")}</OneLine>}
          />
        </FigureRow>
      ) : null}

      <DataTable
        rows={paged.pageRows}
        rowKey={keywordOf}
        rowClassName={(row) => (ticked.has(row.keyword) ? "bg-brand/5" : "")}
        search={{ value: search, onChange: setSearch, placeholder: t("search") }}
        filters={
          <>
            <TickSelect
              label={tk("past.intent")}
              everyWord={tk("past.everyIntent")}
              choices={INTENTS.map((option) => ({ key: option, label: tk(`intents.${option}`) }))}
              ticked={INTENTS.filter((option) => !intentsLeftOut.includes(option))}
              onChange={(next) => setIntentsLeftOut(INTENTS.filter((option) => !next.includes(option)))}
            />
            <TickSelect
              label={t("kd")}
              everyWord={t("anyKd")}
              choices={BANDS.map((band) => ({ key: band, label: t(`bands.${band}`) }))}
              ticked={BANDS.filter((band) => !bandsLeftOut.includes(band))}
              onChange={(next) => setBandsLeftOut(BANDS.filter((band) => !next.includes(band)))}
            />
            {host ? (
              <TickSelect
                label={t("you")}
                everyWord={t("everyIdea")}
                choices={YOU_CHOICES.map((option) => ({ key: option, label: t(`yous.${option}`) }))}
                ticked={YOU_CHOICES.filter((option) => !youLeftOut.includes(option))}
                onChange={(next) => setYouLeftOut(YOU_CHOICES.filter((option) => !next.includes(option)))}
              />
            ) : null}
          </>
        }
        cardHeader={
          <TableBar
            footer={paged.footer}
            noun="keywords"
            actions={
              <>
                {done ? <StatusLabel tone="success">{done}</StatusLabel> : null}
                {canLookUp ? (
                  <AddTickedToList
                    keywords={tickedNow}
                    idleLabel={t("tickFirst")}
                    place={place}
                    back={`${pathname}?kind=${key}`}
                    onAdded={(list, added) => {
                      setTicked(new Set());
                      setDone(t("added", { count: added, list }));
                    }}
                  />
                ) : null}
                <ListDownload
                  fileName={`keyword-ideas-${key}`}
                  rows={sorted}
                  columns={[
                    { header: tc("keyword"), value: (row) => row.keyword },
                    { header: tc("volume"), value: (row) => row.volume },
                    { header: tc("kd"), value: (row) => row.difficulty },
                    { header: tc("intent"), value: (row) => (isIntent(row.intent) ? tk(`intents.${row.intent}`) : row.intent) },
                    { header: tc("position"), value: (row) => row.position },
                    { header: t("page"), value: (row) => row.page },
                  ]}
                />
              </>
            }
          />
        }
        empty={{
          icon: <Lightbulb className="h-8 w-8 text-muted/30" />,
          label: settled || intentsLeftOut.length > 0 || bandsLeftOut.length > 0 || youLeftOut.length > 0
            ? t("noMatch")
            : ideas?.state === "WAITING" ? t("waitingRow") : t("empty"),
        }}
        footer={{ ...paged.footer, note }}
        sort={tableSort}
        columns={columns}
      />
    </ResearchFrame>
  );
}
