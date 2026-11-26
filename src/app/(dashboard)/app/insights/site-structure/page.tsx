"use client";

import { useMemo, useState, type ReactNode } from "react";
import { useMutation, useQuery } from "convex/react";
import { useLocale } from "next-intl";
import { FileText, Network } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { usePlatformTranslations } from "@/src/hooks/usePlatformTranslations";
import { useToast } from "@/src/context/ToastContext";
import { useAdminAction } from "@/src/hooks/useAdminAction";
import { PageHeader, PagePrimaryAction } from "@/src/ui/components/screens/PageHeader";
import { DownloadButton } from "@/src/ui/components/screens/DownloadButton";
import { Button } from "@/src/ui/components/screens/Button";
import { StatusLabel } from "@/src/ui/components/screens/StatusLabel";
import { SettingsCard } from "@/src/ui/components/screens/SettingsCard";
import { Figure, FigureRow } from "@/src/ui/components/screens/Figure";
import HakkenEmptyState from "@/src/ui/components/feedback/HakkenEmptyState";
import { OTHER_SECTION, type KeywordFacts, type PageFacts, type StructureFacts } from "@/convex/utils/structureReview";
import type { PageWords, PlanWords, SectionWords } from "@/convex/utils/structureReviewWords";
import { useInsightsShownSite } from "../_components/useInsights";
import { ReviewChart, planSpec, type ChartWords, type Say } from "./_components/ReviewCharts";
import { coverLines, reviewParts } from "./_components/reviewOrder";
import { Fold, LABEL_TONE, PageDetail, Paragraphs, SectionFigures, cut, head, mono, sayFor, useFolds } from "./_components/ReviewParts";
import { DataTable } from "@/src/ui/components/screens/DataTable";
import { TableBar, type TableNoun } from "@/src/ui/components/screens/TableBar";
import { TagLabel } from "@/src/ui/components/screens/TagLabel";
import { CUT_COLUMN } from "@/src/app/(dashboard)/app/sites/_components/SiteCells";
import { useSitePager } from "@/src/app/(dashboard)/app/sites/_components/useSitePagedTable";

/**
 * Site structure review (docs/plans/active/site-structure-review-plan-2026-11-26.md), under Growth after Page
 * decisions: how a website's pages are laid out, which share keywords and what to change, page by page, drawn and
 * approved on the canvas first (version 8). The page opens with every section closed to one line (Anthony, 26 November
 * 2026: "we should have expandable and collapsible sections on the screen"); the long tables open a row at a time. A
 * super admin makes a review and approves it; the client's users see only an approved one. Its figures are worked out
 * by rule from what the sections saved; the Site structure reviewer writes its words.
 */
export default function SiteStructureReviewPage() {
  const t = usePlatformTranslations("insights.structure") as unknown as ChartWords;
  const tc = usePlatformTranslations("insights.structure.charts") as unknown as ChartWords;
  const locale = useLocale();
  const siteId = useInsightsShownSite();
  const data = useQuery(api.structureReviews.structureReview, siteId ? { siteId } : "skip");
  const make = useMutation(api.structureReviews.makeStructureReview);
  const approve = useMutation(api.structureReviews.approveStructureReview);
  const { showErrorToast } = useToast();
  const action = useAdminAction({ scope: "site-structure-review" });
  const [pdfBusy, setPdfBusy] = useState(false);
  const folds = useFolds();
  const shown = data?.shown ?? null;
  const say = useMemo(() => sayFor(locale, shown?.facts.currency ?? null), [locale, shown?.facts.currency]);

  const download = async () => {
    if (!shown) return;
    setPdfBusy(true);
    try {
      const { downloadReviewPdf } = await import("./_components/ReviewPdf");
      await downloadReviewPdf({ review: shown, t, tc, say, client: data?.client ?? "" });
    } catch (error) {
      showErrorToast(error, { scope: "site-structure-review-pdf" });
    } finally {
      setPdfBusy(false);
    }
  };

  const team = data?.team === true;
  const waiting = shown?.review.status === "WAITING";
  const making = data?.making ?? null;
  const actions = (
    <div className="flex flex-wrap items-center gap-3">
      {shown ? <DownloadButton label={t("download")} busyLabel={t("downloading")} busy={pdfBusy} onClick={() => void download()} /> : null}
      {team && shown && !making ? (
        <Button variant="outline" disabled={action.isBusy()} onClick={() => siteId && void action.run(() => make({ siteId }))}>{t("makeAgain")}</Button>
      ) : null}
      {team && waiting && shown ? (
        <PagePrimaryAction disabled={action.isBusy()} onClick={() => siteId && void action.run(() => approve({ siteId, reviewId: shown.review._id }))}>
          {t("approve", { client: data?.client ?? "" })}
        </PagePrimaryAction>
      ) : null}
      {team && !shown && !making ? (
        <PagePrimaryAction disabled={action.isBusy() || !siteId} onClick={() => siteId && void action.run(() => make({ siteId }))}>{t("make")}</PagePrimaryAction>
      ) : null}
    </div>
  );
  const pills = shown ? (
    shown.review.status === "APPROVED"
      ? <StatusLabel tone="success">{t("approved", { day: shown.review.approvedAt ? say.day(new Date(shown.review.approvedAt).toISOString().slice(0, 10)) : "" })}</StatusLabel>
      : team ? <StatusLabel tone="warning">{t("waiting")}</StatusLabel> : null
  ) : null;
  const header = <PageHeader icon={<Network className="h-5 w-5 text-brand" />} title={t("title")} description={t("description")} pills={pills} action={actions} />;

  if (!siteId) return <>{header}<HakkenEmptyState icon={Network} title={t("emptyTitle")} description={t("noSite")} /></>;
  if (data === undefined) return <>{header}<div className="h-40 animate-pulse rounded-2xl bg-sidebar/30" aria-busy="true" /></>;

  const notices = (
    <>
      {making ? (
        <SettingsCard title={t("makingTitle")}>
          <p className="text-[13px] text-secondary">{t(`making.${(making.place ?? "FACTS").split(":")[0]}`)}</p>
        </SettingsCard>
      ) : null}
      {data.failed ? <SettingsCard title={t("failedTitle")}><p className="text-[13px] text-secondary">{t(`failedWhy.${FAILED_WORDS.has(data.failed.failedWhy ?? "") ? data.failed.failedWhy : "ERROR"}`, { client: data.client })}</p></SettingsCard> : null}
    </>
  );
  if (!shown) {
    return (
      <>
        {header}
        {notices}
        {!making ? <HakkenEmptyState icon={Network} title={t("emptyTitle")} description={team ? t("emptyTeam") : t("emptyClient")} /> : null}
      </>
    );
  }
  return (
    <>
      {header}
      {notices}
      <ReviewBody facts={shown.facts} sections={shown.sections} pages={shown.pages} plan={shown.plan} host={shown.review.host} t={t} tc={tc} say={say} folds={folds} />
    </>
  );
}

type Folds = ReturnType<typeof useFolds>;

/** The reasons a review couldn't be made that the screen has words for (`FAILED_WHYS`); anything else reads as an error. */
const FAILED_WORDS = new Set(["NO_WEBSITE", "NO_SEARCH_CONSOLE", "NOT_BUILT", "STOPPED", "PLAN", "ERROR"]);

function ReviewBody({ facts, sections, pages, plan, host, t, tc, say, folds }: {
  facts: StructureFacts; sections: SectionWords[]; pages: PageWords[]; plan: PlanWords | null; host: string; t: ChartWords; tc: ChartWords; say: Say; folds: Folds;
}) {
  const parts = reviewParts(facts, sections, t, tc, say);
  const pageWords = new Map(pages.map((page) => [page.path, page]));
  const names = new Map(facts.pages.map((page) => [page.path, page.name]));
  const titles = new Map(parts.map((part) => [part.id, part.title]));
  const partName = (id: string) => titles.get(id) ?? id;
  const whenOf = (when: string) => t(`plan.whens.${when}`);
  const open = (id: string) => {
    folds.reveal(id);
    requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };
  const sale = facts.saleWord;
  const year = { from: say.day(facts.span.from), to: say.day(facts.span.to) };
  const ga = facts.analytics ? { from: say.day(facts.analytics.from), to: say.day(facts.analytics.to) } : null;
  const planChart = plan ? planSpec(plan, tc, say, whenOf) : null;
  const contents = [...parts.map((part) => [part.id, part.title] as const), ...(plan ? [["plan", t("parts.plan")] as const, ["tidy", t("parts.tidy")] as const] : []), ["cover", t("parts.cover")] as const];

  const extraFor = (id: string): ReactNode => {
    if (id === "stands") return <KeywordTable table="top" title={t(facts.topFor === "CATEGORY" ? "keywords.topCategoryTitle" : "keywords.topTitle")} keywords={facts.topKeywords} names={names} t={t} say={say} />;
    if (id === "sharing") {
      return (
        <SmallTable table="pairs" title={t("pairsTable.title")} noun="kinds" rows={facts.pairs} rowKey={(row) => row.kind} columns={[
          { key: "kind", header: head(t("pairsTable.kind"), t("pairsTable.kindHover")), cell: (row) => cut(tc(`pairs.names.${row.kind}`)) },
          { key: "example", header: head(t("pairsTable.example"), t("pairsTable.exampleHover")), cell: (row) => cut(row.keyword, "text-[12px] text-secondary") },
          { key: "keywords", header: head(t("pairsTable.keywords"), t("pairsTable.keywordsHover")), number: true, cell: (row) => mono(say.n(row.keywords)) },
        ]} />
      );
    }
    if (id === "gaps") {
      return (
        <SmallTable table="gaps" title={t("gapsTable.title")} noun="keywords" rows={facts.gaps} rowKey={(row) => row.keyword} columns={[
          { key: "keyword", header: t("keywords.keyword"), cell: (row) => cut(row.keyword) },
          { key: "adds", header: head(t("gapsTable.adds"), t("gapsTable.addsHover")), cell: (row) => cut(row.head, "text-[12px] text-secondary") },
          { key: "searches", header: head(t("keywords.searches"), t("keywords.searchesHover")), number: true, cell: (row) => mono(say.n(row.searches)) },
          { key: "position", header: head(t("keywords.position"), t("keywords.positionHover")), number: true, cell: (row) => mono(say.position(row.position)) },
          { key: "pages", header: head(t("keywords.pages"), t("keywords.pagesHover")), cell: (row) => cut(row.pages.map((path) => names.get(path) ?? path).join(", "), "text-[12px] text-secondary") },
        ]} />
      );
    }
    if (id === "blog" && facts.blog) {
      return (
        <SmallTable table="ground" title={t("groundTable.title")} noun="pairs" rows={facts.blog.sameGround} rowKey={(row) => row.paths.join(" ")} columns={[
          { key: "posts", header: t("groundTable.posts"), cell: (row) => cut(row.paths.map((path) => names.get(path) ?? path).join(", ")) },
          { key: "keywords", header: head(t("groundTable.keywords"), t("groundTable.keywordsHover")), number: true, cell: (row) => mono(say.n(row.keywords)) },
          { key: "shown", header: head(t("groundTable.shown"), t("groundTable.shownHover")), number: true, cell: (row) => mono(say.n(row.impressions)) },
        ]} />
      );
    }
    if (id === "sells" && ga) {
      const byPath = new Map(facts.pages.map((page) => [page.path, page]));
      return (
        <SmallTable table="sells" title={t("sellsTable.title")} noun="pages" rows={facts.sells.pages.flatMap((path) => byPath.get(path) ?? [])} rowKey={(row) => row.path} columns={[
          { key: "page", header: t("sellsTable.page"), cell: (row) => cut(row.name) },
          { key: "visits", header: head(t("sellsTable.visits"), t("sellsTable.visitsHover", ga)), number: true, cell: (row) => mono(say.n(row.visits)) },
          { key: "sold", header: head(t("sellsTable.sold", { sale }), t("sellsTable.soldHover", { sale })), number: true, cell: (row) => mono(say.n(row.sales)) },
          { key: "worth", header: head(t("sellsTable.worth"), t("sellsTable.worthHover", { sale })), number: true, cell: (row) => mono(say.money(row.worth)) },
        ]} />
      );
    }
    const section = facts.sections.find((entry) => entry.id === id);
    if (!section) return null;
    const name = partName(id);
    return (
      <>
        <KeywordTable table={`kw-${section.id}`} title={section.id !== OTHER_SECTION ? t("keywords.title", { name }) : facts.sections.length === 1 ? t("keywords.onlyTitle") : t("keywords.otherTitle")} keywords={section.keywords} names={names} t={t} say={say} />
        <PageRows table={`pages-${section.id}`} title={t("pages.title", { name })} paths={section.reviewed} facts={facts} words={pageWords} host={host} t={t} say={say} />
      </>
    );
  };

  return (
    <>
      {plan ? (
        <SettingsCard title={t("first")}>
          <div className="flex flex-col gap-1.5">{plan.first.says.map((line) => <p key={line} className="text-[13px] text-foreground">{line}</p>)}</div>
          <ol className="flex flex-col gap-2.5 pt-1">
            {plan.first.steps.map((step, at) => (
              <li key={step.step} className="flex gap-3 text-[13px] text-foreground">
                <span className="font-mono text-brand">{at + 1}</span>
                <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span>{step.words}</span>
                  <a href="#plan" onClick={(event) => { event.preventDefault(); open("plan"); }} className="text-[12px] text-secondary hover:text-foreground">{t("seeStep", { step: step.step })}</a>
                </span>
              </li>
            ))}
          </ol>
        </SettingsCard>
      ) : null}
      <FigureRow>
        <Figure label={t("figures.clicks")} value={say.n(facts.totals.clicks)} detail={t("figures.dates", year)} arrow={false} />
        <Figure label={t("figures.impressions")} value={say.n(facts.totals.impressions)} detail={t("figures.impressionsDetail")} arrow={false} />
        <Figure label={t("figures.shared")} value={say.n(facts.totals.shared)} detail={t("figures.sharedDetail")} arrow={false} />
        {ga ? <Figure label={t("figures.sold", { sale })} value={say.n(facts.totals.sales)} detail={facts.totals.worth > 0 ? t("figures.worth", { worth: say.money(facts.totals.worth), ...ga }) : t("figures.visits", { visits: say.n(facts.totals.visits), ...ga })} arrow={false} /> : null}
      </FigureRow>
      <SettingsCard title={t("about")}>
        <p className="max-w-3xl text-[13px] leading-relaxed text-foreground">{t("aboutSays", { host, ...year })}</p>
        <p className="pt-2 text-[12px] text-muted">{t("contents")}</p>
        <ol className="grid grid-cols-1 gap-x-8 gap-y-1.5 md:grid-cols-2">
          {contents.map(([id, title], at) => (
            <li key={id}>
              <a href={`#${id}`} onClick={(event) => { event.preventDefault(); open(id); }} className="flex gap-3 text-[13px] text-foreground hover:text-brand">
                <span className="w-5 font-mono text-[12px] text-brand">{at + 1}</span>{title}
              </a>
            </li>
          ))}
        </ol>
      </SettingsCard>
      {parts.map((part) => {
        const section = facts.sections.find((entry) => entry.id === part.id);
        return (
          <Fold
            key={part.id} id={part.id} title={part.title} summary={part.words?.closed ?? ""} open={folds.isOpen(part.id)} onToggle={() => folds.toggle(part.id)}
            words={(
              <>
                {section ? <SectionFigures section={section} facts={facts} t={t} say={say} /> : null}
                <Paragraphs lines={part.words?.paragraphs ?? []} />
                {section?.id === facts.homeSection ? <p className="text-[12px] text-secondary">{t("parts.homeLeftOut")}</p> : null}
              </>
            )}
          >
            {part.charts.map((spec) => <ReviewChart key={spec.title} spec={spec} />)}
            {extraFor(part.id)}
          </Fold>
        );
      })}
      {plan ? (
        <>
          <Fold id="plan" title={t("parts.plan")} summary={plan.first.says[0] ?? ""} open={folds.isOpen("plan")} onToggle={() => folds.toggle("plan")} words={null}>
            {planChart ? <ReviewChart spec={planChart} /> : null}
            <PlanRows plan={plan} facts={facts} partName={partName} t={t} say={say} />
          </Fold>
          <Fold
            id="tidy" title={t("parts.tidy")} summary={t("tidySays")} open={folds.isOpen("tidy")} onToggle={() => folds.toggle("tidy")}
            words={(
              <ol className="flex max-w-3xl flex-col gap-2">
                {plan.tidy.map((rule, at) => (
                  <li key={rule} className="flex gap-3 text-[13px] leading-relaxed text-foreground"><span className="w-5 shrink-0 font-mono text-brand">{at + 1}</span><span>{rule}</span></li>
                ))}
              </ol>
            )}
          />
        </>
      ) : null}
      <Fold id="cover" title={t("parts.cover")} summary={coverLines(facts, t, say)[0]} open={folds.isOpen("cover")} onToggle={() => folds.toggle("cover")} words={<Paragraphs lines={coverLines(facts, t, say)} />} />
    </>
  );
}

// ---------------------------------------------------------------------------------------------------------------------
// The review's tables: lean, one line a row, each paged by the house pager (AGENTS.md, "Tables are lean").

const NUMBER_COLUMN = "w-px whitespace-nowrap";
const EMPTY = { icon: <FileText className="h-8 w-8 text-muted/30" />, label: "" };

/** A list of keywords with their searches, position and the pages Google shows for them. */
function KeywordTable({ table, title, keywords, names, t, say }: { table: string; title: string; keywords: readonly KeywordFacts[]; names: ReadonlyMap<string, string>; t: ChartWords; say: Say }) {
  const pager = useSitePager(keywords, { table });
  if (keywords.length === 0) return null;
  return (
    <DataTable
      rows={pager.pageRows}
      footer={pager.footer}
      rowKey={(row) => row.keyword}
      empty={EMPTY}
      cardHeader={<TableBar footer={pager.footer} noun="keywords" title={title} />}
      columns={[
        { key: "keyword", header: t("keywords.keyword"), className: `${CUT_COLUMN.first} min-w-[160px]`, cell: (row) => cut(row.keyword) },
        { key: "searches", header: head(t("keywords.searches"), t("keywords.searchesHover")), align: "right", className: NUMBER_COLUMN, cell: (row) => mono(row.searches === null ? "–" : say.n(row.searches)) },
        { key: "position", header: head(t("keywords.position"), t("keywords.positionHover")), align: "right", className: NUMBER_COLUMN, cell: (row) => mono(say.position(row.position)) },
        { key: "pages", header: head(t("keywords.pages"), t("keywords.pagesHover")), className: CUT_COLUMN.second, cell: (row) => cut(row.pages.map((path) => names.get(path) ?? path).join(", "), "text-[12px] text-secondary") },
      ]}
    />
  );
}

/** A section's pages, one row each, every row closed at first: the page, four figures and what to do. */
function PageRows({ table, title, paths, facts, words, host, t, say }: {
  table: string; title: string; paths: readonly string[]; facts: StructureFacts; words: ReadonlyMap<string, PageWords>; host: string; t: ChartWords; say: Say;
}) {
  const byPath = new Map(facts.pages.map((page) => [page.path, page]));
  const rows = paths.flatMap((path) => byPath.get(path) ?? []);
  const pager = useSitePager(rows, { table });
  if (rows.length === 0) return null;
  const year = { from: say.day(facts.span.from), to: say.day(facts.span.to) };
  const sold = facts.analytics ? { from: say.day(facts.analytics.from), to: say.day(facts.analytics.to) } : year;
  const sale = facts.saleWord;
  return (
    <DataTable
      rows={pager.pageRows}
      footer={pager.footer}
      rowKey={(page) => page.path}
      empty={EMPTY}
      cardHeader={<TableBar footer={pager.footer} noun="pages" title={title} />}
      rowDetail={{ label: (page) => t("pages.open", { name: page.name }), content: (page) => <PageDetail page={page} words={words.get(page.path)} host={host} facts={facts} t={t} say={say} /> }}
      columns={[
        { key: "page", header: t("pages.page"), className: "w-full max-w-0 min-w-[160px]", cell: (page) => cut(page.name) },
        { key: "clicks", header: head(t("pages.clicks"), t("pages.clicksHover", year)), align: "right", className: NUMBER_COLUMN, cell: (page) => mono(say.n(page.clicks)) },
        { key: "position", header: head(t("pages.position"), t("pages.positionHover")), align: "right", className: NUMBER_COLUMN, cell: (page) => mono(say.position(page.position)) },
        ...(facts.analytics ? [
          { key: "sold", header: head(t("pages.sold", { sale }), t("pages.soldHover", sold)), align: "right" as const, className: NUMBER_COLUMN, cell: (page: PageFacts) => mono(say.n(page.sales)) },
          { key: "worth", header: head(t("pages.worth"), t("pages.worthHover", { sale })), align: "right" as const, className: NUMBER_COLUMN, cell: (page: PageFacts) => mono(say.money(page.worth)) },
        ] : []),
        {
          key: "label", header: t("pages.label"), className: NUMBER_COLUMN, cell: (page) => {
            const label = words.get(page.path)?.label;
            return label ? <StatusLabel tone={LABEL_TONE[label]}>{t(`pages.labels.${label}`)}</StatusLabel> : <StatusLabel tone="neutral">{t("pages.labels.NONE")}</StatusLabel>;
          },
        },
      ]}
    />
  );
}

/** The plan's steps, one row each, every row closed at first: the step, when, its part and its searches. */
function PlanRows({ plan, facts, partName, t, say }: { plan: PlanWords; facts: StructureFacts; partName: (id: string) => string; t: ChartWords; say: Say }) {
  const names = new Map(facts.pages.map((page) => [page.path, page.name]));
  const pager = useSitePager(plan.steps, { table: "plan" });
  return (
    <DataTable
      rows={pager.pageRows}
      footer={pager.footer}
      rowKey={(step) => `step-${step.at}`}
      empty={EMPTY}
      cardHeader={<TableBar footer={pager.footer} noun="steps" title={t("plan.title")} />}
      rowDetail={{
        label: (step) => t("plan.open", { step: step.at }),
        content: (step) => (
          <div id={`step-${step.at}`} className="grid scroll-mt-4 grid-cols-[auto_1fr] gap-x-4 gap-y-2 pt-1">
            <span className="whitespace-nowrap pt-0.5 text-[12px] text-muted">{t("plan.issue")}</span>
            <p className="max-w-3xl text-[13px] leading-relaxed text-foreground">{step.issue}</p>
            <span className="whitespace-nowrap pt-0.5 text-[12px] text-muted">{t("plan.pages")}</span>
            <p className="flex max-w-3xl flex-wrap gap-x-4 gap-y-1">
              {step.pages.length > 0 ? step.pages.map((path) => <TagLabel key={path}>{names.get(path) ?? path}</TagLabel>) : <TagLabel>{t("plan.everyPage")}</TagLabel>}
            </p>
            <span className="whitespace-nowrap pt-0.5 text-[12px] text-muted">{t("plan.tasks")}</span>
            <ol className="flex max-w-3xl flex-col gap-1.5">
              {step.tasks.map((task, at) => (
                <li key={task} className="flex gap-2 text-[13px] leading-relaxed text-foreground"><span className="w-4 shrink-0 font-mono text-brand">{at + 1}</span><span>{task}</span></li>
              ))}
            </ol>
          </div>
        ),
      }}
      columns={[
        { key: "step", header: t("plan.step"), className: "w-[47%] max-w-0 min-w-[160px]", cell: (step) => <span className="block truncate text-[13px] text-foreground" title={step.title}><span className="mr-2 font-mono text-[12px] text-brand">{step.at}</span>{step.title}</span> },
        { key: "when", header: t("plan.when"), className: NUMBER_COLUMN, cell: (step) => <span className="text-[12px] text-secondary">{t(`plan.whens.${step.when}`)}</span> },
        { key: "parts", header: t("plan.parts"), className: "w-[26%] max-w-0", cell: (step) => cut(step.sections.map(partName).join(", "), "text-[12px] text-secondary") },
        { key: "searches", header: head(t("plan.searches"), t("plan.searchesHover")), align: "right", className: NUMBER_COLUMN, cell: (step) => mono(step.searches === null ? "–" : say.n(step.searches)) },
      ]}
    />
  );
}

/** A short table of a few rows, named first, each further column a figure or a few words. */
function SmallTable<Row>({ table, title, noun, rows, rowKey, columns }: {
  table: string;
  title: string;
  noun: TableNoun;
  rows: readonly Row[];
  rowKey: (row: Row) => string;
  columns: Array<{ key: string; header: ReactNode; cell: (row: Row) => ReactNode; number?: boolean; words?: boolean }>;
}) {
  const pager = useSitePager(rows, { table });
  if (rows.length === 0) return null;
  return (
    <DataTable
      rows={pager.pageRows}
      footer={pager.footer}
      rowKey={rowKey}
      empty={EMPTY}
      cardHeader={<TableBar footer={pager.footer} noun={noun} title={title} />}
      columns={columns.map((column, at) => ({
        key: column.key,
        header: column.header,
        align: column.number ? "right" as const : undefined,
        className: at === 0 ? `${CUT_COLUMN.first} min-w-[160px]` : column.number ? NUMBER_COLUMN : CUT_COLUMN.second,
        cell: column.cell,
      }))}
    />
  );
}
