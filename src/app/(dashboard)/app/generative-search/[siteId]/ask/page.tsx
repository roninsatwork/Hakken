"use client";

import { useMemo, useState, type FormEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useMutation, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { useTranslations } from "next-intl";
import { MessageSquareQuote, Send } from "lucide-react";
import { api } from "@/convex/_generated/api";
import type { AiEngine } from "@/convex/seoAiEngines";
import { ukDay } from "@/convex/utils/calendarPeriods";
import { generativeAskedPath } from "@/convex/utils/generativeSearchPaths";
import { wordStartMatcher } from "@/convex/utils/wordStarts";
import { formatDateTime } from "@/src/lib/dates";
import { useAdminAction } from "@/src/hooks/useAdminAction";
import { DataTable } from "@/src/ui/components/screens/DataTable";
import { TextAreaField } from "@/src/ui/components/screens/Field";
import { Notice } from "@/src/ui/components/screens/Notice";
import { PageHeader, PagePrimaryAction } from "@/src/ui/components/screens/PageHeader";
import { FieldHint, SettingsCard } from "@/src/ui/components/screens/SettingsCard";
import { StatusLabel } from "@/src/ui/components/screens/StatusLabel";
import { TableBar } from "@/src/ui/components/screens/TableBar";
import { TickSelect } from "@/src/ui/components/screens/TickSelect";
import { useEngineLabel } from "@/src/ui/components/seo/engineLabel";
import { RecordLinkCell } from "../../../sites/_components/SiteCells";
import { SiteSees } from "../../../sites/_components/SiteSees";
import { askSeen } from "@/convex/utils/sees/eyeData/generativeSearch";
import { formatNumericDay } from "../../../sites/_components/siteFormat";
import { useSiteId } from "../../../sites/_components/useSite";
import { useSitePager } from "../../../sites/_components/useSitePagedTable";
import { sharedSiteQuery, useSiteSearch } from "../../../sites/_components/useSiteParam";
import { useSiteSortedList, type SiteSortColumns } from "../../../sites/_components/useSiteSort";

type Asked = FunctionReturnType<typeof api.generativeAsk.askedQuestions>[number];

/** The table's order: newest first as it opens; any heading sorts the whole list, blanks last. */
const SORTS: SiteSortColumns<Asked, "question" | "asked" | "answers" | "namedYou" | "tracked"> = {
  question: { value: (row) => row.prompt, first: "asc" },
  asked: { value: (row) => row.askedAt, first: "desc" },
  answers: { value: (row) => row.answered, first: "desc" },
  namedYou: { value: (row) => row.namedYou, first: "desc" },
  tracked: { value: (row) => Number(row.tracked), first: "desc" },
};
const promptOf = (row: Asked) => row.prompt;

/**
 * Ask AI assistants (docs/plans/active/generative-search-ask-plan-2026-11-25.md, A2; drawn and agreed as
 * `docs/plans/assets/generative-search-ask/Ask.dc.html`, 25 November 2026: "Yes, build them"). Type a question, tick
 * the assistants, see what it costs and the credits left, and ask: the question's own page opens and fills in as each
 * answer comes back. Below, every question asked for the website, newest first.
 */
export default function GenerativeAskPage() {
  const t = useTranslations("generativeSearch.ask");
  const tm = useTranslations("generativeSearch.mentions");
  const router = useRouter();
  const params = useSearchParams();
  const siteId = useSiteId();
  const engineLabel = useEngineLabel();
  const setup = useQuery(api.generativeAsk.askSetup, { siteId });
  const asked = useQuery(api.generativeAsk.askedQuestions, { siteId });
  const askQuestion = useMutation(api.generativeAsk.askQuestion);
  const { run, isBusy } = useAdminAction({ scope: "generative-search-ask" });

  // A buyer question's Ask this question opens the page with it typed in (generative-search-buyer-questions-plan-2026-12-04.md, B3).
  const [text, setText] = useState(() => params.get("question") ?? "");
  const [ticked, setTicked] = useState<string[] | null>(null);
  const engines = ticked ?? setup?.engines ?? [];
  // A question costs the same whatever number of assistants are ticked (generative-search-ask-plan-2026-11-25.md, A7).
  const cost = setup?.perQuestion ?? 0;
  const canAsk = setup?.switchedOn === true && engines.length > 0 && text.trim().length > 0 && !isBusy();
  const opens = (askId: string) => `${generativeAskedPath(siteId, askId)}${sharedSiteQuery(params).replace(/^\?/, "&")}`;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!canAsk) return;
    const outcome = await run(() => askQuestion({ siteId, prompt: text, engines: engines as AiEngine[] }), { fallbackMessage: t("box.failed") });
    if (outcome.ok) router.push(opens(outcome.data));
  };

  const [search, setSearch, settled] = useSiteSearch();
  const matches = wordStartMatcher(settled.toLowerCase());
  const rows = asked?.filter((row) => !matches || matches(row.prompt));
  const { rows: sorted, tableSort } = useSiteSortedList(rows, SORTS, { opening: "asked", name: promptOf });
  const pager = useSitePager(sorted, { isLoading: asked === undefined });
  // Ask AI assistants' own eye (generative-search-four-pages-plan-2026-11-25.md, F7): the questions asked, those no
  // assistant named you on, and those naming you that aren't tracked.
  const te = useTranslations("generativeSearch.ask.eye");
  const eyeData = useMemo(() => (asked ? askSeen(asked.map((row) => ({ prompt: row.prompt, answered: row.answered, namedYou: row.namedYou, tracked: row.tracked })), { notNamed: te("notNamed"), notTracked: te("notTracked") }) : undefined), [asked, te]);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader icon={<Send className="h-5 w-5 text-brand" />} title={t("title")} description={t("description")} />
      <SiteSees section="generativeSearch" screen="aiAsk" eye="ask" seen={null} data={eyeData} />
      {setup && !setup.switchedOn ? <Notice tone="warning">{t("box.off")}</Notice> : null}
      <SettingsCard title={t("box.title")}>
        <p className="max-w-2xl text-[12px] leading-relaxed text-secondary">{t("box.intro")}</p>
        <form onSubmit={submit} className="flex flex-col gap-3">
          <TextAreaField
            label={t("box.question")}
            placeholder={t("box.placeholder")}
            value={text}
            onChange={(event) => setText(event.target.value)}
            className="min-h-[88px]"
            maxLength={300}
            required
          />
          <div className="flex flex-wrap items-center gap-3">
            <TickSelect
              label={tm("chart.assistants")}
              everyWord={tm("chart.everyAssistant")}
              choices={(setup?.engines ?? []).map((engine) => ({ key: engine, label: engineLabel(engine) }))}
              ticked={engines}
              onChange={setTicked}
            />
            <span className="min-w-0 flex-1">
              {setup ? (
                <FieldHint>
                  {engines.length === 0
                    ? t("box.noAssistant")
                    : `${t("box.cost", { count: cost })} ${t("box.left", { left: Math.max(0, setup.left) })}`}
                </FieldHint>
              ) : null}
            </span>
            <PagePrimaryAction type="submit" icon={<Send className="h-4 w-4" />} disabled={!canAsk}>
              {isBusy() ? t("box.asking") : t("box.button")}
            </PagePrimaryAction>
          </div>
        </form>
      </SettingsCard>

      <DataTable
        rows={pager.pageRows}
        rowKey={(row) => row.askId}
        search={{ value: search, onChange: setSearch, placeholder: tm("table.search") }}
        cardHeader={<TableBar footer={pager.footer} noun="questions" title={t("table.title")} description={t("table.description")} />}
        empty={{ icon: <MessageSquareQuote className="h-8 w-8 text-muted/30" />, label: (asked?.length ?? 0) > 0 ? tm("table.noMatch") : t("table.empty") }}
        footer={pager.footer}
        sort={tableSort}
        columns={[
          { key: "question", header: t("table.columns.question"), sortable: true, className: "w-full max-w-0 min-w-[160px]", cell: (row) => <RecordLinkCell cut href={opens(row.askId)}>{row.prompt}</RecordLinkCell> },
          {
            key: "asked",
            header: t("table.columns.asked"),
            sortable: true,
            className: "w-px whitespace-nowrap",
            cell: (row) => <span className="block truncate font-mono text-[12px] text-foreground" title={formatDateTime(row.askedAt)}>{formatNumericDay(ukDay(row.askedAt))}</span>,
          },
          {
            key: "answers",
            header: <span title={t("table.columns.answersHover")}>{t("table.columns.answers")}</span>,
            sortable: true,
            align: "right",
            className: "w-px whitespace-nowrap",
            cell: (row) => {
              const words = <span className="font-mono text-[12px]">{t("table.of", { count: row.answered, total: row.asked })}</span>;
              // Still coming in: the icon turns until the last answer is back.
              return row.answered < row.asked ? <StatusLabel tone="info" icon="working">{words}</StatusLabel> : words;
            },
          },
          {
            key: "namedYou",
            header: <span title={t("table.columns.namedYouHover")}>{t("table.columns.namedYou")}</span>,
            sortable: true,
            align: "right",
            className: "w-px whitespace-nowrap",
            cell: (row) => <span className="font-mono text-[12px]">{t("table.of", { count: row.namedYou, total: row.answered })}</span>,
          },
          {
            key: "tracked",
            header: <span title={t("table.columns.trackedHover")}>{t("table.columns.tracked")}</span>,
            sortable: true,
            className: "w-px whitespace-nowrap",
            cell: (row) => (row.tracked
              ? <StatusLabel tone="success">{t("table.columns.tracked")}</StatusLabel>
              : <span className="text-[12px] text-muted" title={t("table.notTracked")}>–</span>),
          },
        ]}
      />
    </div>
  );
}
