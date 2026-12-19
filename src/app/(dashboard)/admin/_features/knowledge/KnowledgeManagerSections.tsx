"use client";

import { Select } from "@/src/ui/components/screens/Select";
import type { FormEvent, ReactNode } from "react";
import { useTranslations } from "next-intl";
import type { FunctionReturnType } from "convex/server";
import { api } from "@/convex/_generated/api";
import type { Doc, Id } from "@/convex/_generated/dataModel";
import {
  Database,
  Loader2,
  Search,
  TestTube2,
  Wrench,
} from "lucide-react";
import { Button, buttonClasses } from "@/src/ui/components/screens/Button";
import { Field } from "@/src/ui/components/screens/Field";
import { Figure } from "@/src/ui/components/screens/Figure";
import { Notice } from "@/src/ui/components/screens/Notice";
import { SaveError } from "@/src/ui/components/screens/SaveControls";
import { WriteButton } from "@/src/ui/components/screens/AccessLevel";
import { StatusLabel } from "@/src/ui/components/screens/StatusLabel";
import { formatDate } from "@/src/lib/dates";

type KnowledgeDocument = Doc<"knowledgeDocuments">;
type KnowledgeDocumentId = Id<"knowledgeDocuments">;
type QualitySummary = FunctionReturnType<typeof api.knowledge.getQualitySummary>;
export type RetrievalTestResult = FunctionReturnType<typeof api.knowledgeActions.testRetrieval>;

export type KnowledgeTab = "Website" | "File" | "Text";

export type RenderInspectAction = (
  documentId: KnowledgeDocumentId,
  document: KnowledgeDocument | undefined,
  className: string,
  label?: string,
) => ReactNode;

/**
 * A row's small icon button here: square, 28px, a thin line when pointed at and never a fill, as the kit's
 * `RowIconButton` draws it (docs/design-system/components/RowActions). Kept as classes because these buttons are
 * `WriteButton`s and the inspect action's link, which `RowIconButton` can't be.
 */
export const KNOWLEDGE_ICON_BUTTON =
  "flex h-7 w-7 shrink-0 items-center justify-center border border-transparent text-secondary transition-colors hover:border-line-control hover:text-foreground disabled:opacity-40 [&_svg]:h-3.5 [&_svg]:w-3.5";

function formatCoveragePercent(value: number) {
  return `${Math.round(value * 100)}%`;
}

export function KnowledgeStatsGrid({ totals }: { totals: QualitySummary["totals"] | undefined }) {
  const t = useTranslations("ai.knowledge.manager");

  return (
    <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
      {[
        { label: t("stats.documents"), value: totals ? totals.documents.toLocaleString() : "...", tone: "text-foreground" },
        { label: t("stats.ready"), value: totals ? totals.ready.toLocaleString() : "...", tone: "text-success" },
        { label: t("stats.ingesting"), value: totals ? (totals.pending + totals.processing).toLocaleString() : "...", tone: "text-warning" },
        { label: t("stats.failed"), value: totals ? totals.failed.toLocaleString() : "...", tone: "text-destructive" },
        { label: t("stats.drift"), value: totals ? totals.embeddingDrift.toLocaleString() : "...", tone: "text-warning" },
        { label: t("stats.chunks"), value: totals ? totals.sampledChunks.toLocaleString() : "...", tone: "text-secondary" },
      ].map((item) => (
        <Figure key={item.label} label={item.label} value={<span className={item.tone}>{item.value}</span>} />
      ))}
    </div>
  );
}

export function KnowledgeCoveragePanel({
  coverage,
}: {
  coverage: NonNullable<QualitySummary["topicCoverage"]>;
}) {
  const t = useTranslations("ai.knowledge.manager");

  return (
    <div className="border border-line px-4 py-4 flex flex-col gap-3">
      <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-foreground">
            <Database className="w-4 h-4 text-brand" />
            <h3 className="text-[13px] font-semibold">{t("coverage.title")}</h3>
          </div>
          <p className="text-[12px] text-secondary mt-1">
            {t("coverage.description")}
          </p>
        </div>
        <div className="min-w-[120px]">
          <Figure label={t("coverage.label")} value={formatCoveragePercent(coverage.score)} />
        </div>
      </div>
      {/* Each topic ticked when a ready document covers it, flagged when none does. */}
      <div className="flex flex-wrap gap-x-4 gap-y-1.5">
        {coverage.terms.map((term) => (
          <StatusLabel key={term.term} tone={term.covered ? "success" : "warning"}>
            {term.term}
          </StatusLabel>
        ))}
      </div>
      <div className="text-[12px] text-secondary">
        {t("coverage.summary", {
          covered: coverage.coveredCount,
          total: coverage.totalCount,
          count: coverage.readyDocumentCount,
          recommendation: coverage.recommendation,
        })}
      </div>
    </div>
  );
}

export function KnowledgeRetrievalPanel({
  query,
  onQueryChange,
  onSubmit,
  submittedQuery,
  result,
  actionError,
  documents,
  renderInspectAction,
}: {
  query: string;
  onQueryChange: (value: string) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  submittedQuery: string;
  result: RetrievalTestResult | undefined;
  actionError: string;
  documents: KnowledgeDocument[];
  renderInspectAction: RenderInspectAction;
}) {
  const t = useTranslations("ai.knowledge.manager");

  return (
    <div className="border border-line px-4 py-4 flex flex-col gap-4">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <TestTube2 className="w-4 h-4 text-brand" />
          <h3 className="text-[13px] font-semibold text-foreground">{t("retrieval.title")}</h3>
        </div>
        <form onSubmit={onSubmit} className="flex flex-col sm:flex-row gap-2 lg:min-w-[460px]">
          {/* The heading beside it already says what this box is for, so the
              name is kept for a screen reader and not repeated on screen. */}
          <Field
            label={t("retrieval.searchLabel")}
            type="text"
            value={query}
            onChange={(event) => onQueryChange(event.target.value)}
            placeholder={t("retrieval.searchLabel")}
            labelHidden
            wrapperClassName="flex-1"
          />
          <WriteButton
            type="submit"
            disabled={!query.trim()}
            className={buttonClasses("outline")}
          >
            <Search className="w-3.5 h-3.5" />
            {t("retrieval.test")}
          </WriteButton>
        </form>
      </div>

      <SaveError>{actionError}</SaveError>

      {submittedQuery.trim() && result === undefined && (
        <div className="py-4 flex items-center gap-2 text-[13px] text-secondary">
          <Loader2 className="w-4 h-4 animate-spin" />
          {t("retrieval.checking")}
        </div>
      )}

      {result && (
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-3 text-[12px] text-muted">
            <span>{t("retrieval.found", { count: result.found })}</span>
            <span>{t("retrieval.read", { count: result.matches.length })}</span>
            {result.leftOut.length > 0 && <span>{t("retrieval.leftOut", { count: result.leftOut.length })}</span>}
          </div>
          {result.matches.length === 0 && result.leftOut.length === 0 ? (
            <div className="border border-line px-4 py-3 text-[13px] text-secondary">
              {t("retrieval.noMatches")}
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              {/* What is read, in reading order, then what the relevance
                  cut-off left out — dimmed, so the difference shows. */}
              {[
                ...result.matches.map((passage, index) => ({
                  passage,
                  leftOut: false,
                  label: t("retrieval.readPosition", { position: index + 1, count: result.matches.length }),
                })),
                ...result.leftOut.map((passage) => ({ passage, leftOut: true, label: t("retrieval.leftOutLabel") })),
              ].map(({ passage, leftOut, label }) => (
                <div
                  key={passage.chunkId}
                  className={`border border-line px-4 py-3 flex flex-col gap-2${leftOut ? " opacity-60" : ""}`}
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-[13px] font-semibold text-foreground truncate">{passage.title}</div>
                      <div className="text-[12px] text-muted mt-1">{label}</div>
                    </div>
                    {renderInspectAction(
                      passage.documentId,
                      documents.find((entry) => entry._id === passage.documentId),
                      KNOWLEDGE_ICON_BUTTON,
                    )}
                  </div>
                  <pre className="font-mono text-[12px] text-secondary whitespace-pre-wrap break-words leading-relaxed max-h-28 overflow-auto">
                    {passage.preview}
                  </pre>
                </div>
              ))}
            </div>
          )}
          <Notice tone="warning">{result.safetyNotice}</Notice>
        </div>
      )}
    </div>
  );
}

export function KnowledgeFlaggedPanel({
  flaggedDocuments,
  isBulkRepairing,
  onRepairAll,
  repairingDocumentIds,
  onRetryDocument,
  documents,
  renderInspectAction,
}: {
  flaggedDocuments: QualitySummary["flaggedDocuments"];
  isBulkRepairing: boolean;
  onRepairAll: () => void;
  repairingDocumentIds: Record<string, boolean>;
  onRetryDocument: (documentId: KnowledgeDocumentId) => void;
  documents: KnowledgeDocument[];
  renderInspectAction: RenderInspectAction;
}) {
  const t = useTranslations("ai.knowledge.manager");

  return (
    <div className="flex flex-col gap-3">
      <Notice
        tone="warning"
        action={(
          <Button variant="outline" onClick={onRepairAll} disabled={isBulkRepairing} className="w-fit">
            {isBulkRepairing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Wrench className="w-3.5 h-3.5" />}
            {t("flagged.repairAll")}
          </Button>
        )}
      >
        <span className="font-semibold">{t("flagged.title")}</span>
      </Notice>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
        {flaggedDocuments.map((item) => (
          <div key={item.documentId} className="border border-line px-3 py-2 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-[13px] text-foreground font-semibold truncate">{item.title}</div>
              <div className="flex flex-wrap gap-2 text-[12px] text-muted mt-1">
                <span className="first-letter:uppercase">{item.flag.toLowerCase().replaceAll("_", " ")}</span>
                <span>{item.status}</span>
                <span>{t("flagged.chunks", { count: item.chunkCount })}</span>
                {item.lastIngestedAt && <span>{t("flagged.fresh", { date: formatDate(item.lastIngestedAt) })}</span>}
              </div>
              {item.embeddingDrift && (
                <div className="text-[11px] text-warning mt-1 truncate">
                  {item.embeddingDrift.storedModelId || t("flagged.unknownModel")} {"->"} {item.embeddingDrift.activeModelId}
                </div>
              )}
              {item.lastIngestionError && (
                <div className="text-[11px] text-destructive mt-1 truncate">
                  {item.lastIngestionError}
                </div>
              )}
            </div>
            {renderInspectAction(
              item.documentId,
              documents.find((entry) => entry._id === item.documentId),
              buttonClasses("quiet", "flex shrink-0 items-center gap-2 disabled:opacity-40"),
              t("flagged.inspect"),
            )}
            <WriteButton
              type="button"
              onClick={() => onRetryDocument(item.documentId)}
              disabled={repairingDocumentIds[item.documentId]}
              className={buttonClasses("quiet", "flex shrink-0 items-center gap-2")}
            >
              {repairingDocumentIds[item.documentId] ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Wrench className="w-3.5 h-3.5" />}
              {t("flagged.repair")}
            </WriteButton>
          </div>
        ))}
      </div>
    </div>
  );
}

export function KnowledgeTabSwitcher({
  activeTab,
  onTabChange,
}: {
  activeTab: KnowledgeTab;
  onTabChange: (tab: KnowledgeTab) => void;
}) {
  const t = useTranslations("ai.knowledge.manager");

  return (
    // A drop-down, not a row of tabs to press (AGENTS.md, "No view switches": never a choice on a form).
    <Select
      aria-label={t("tabs.label")}
      value={activeTab}
      onChange={(next) => onTabChange(next as KnowledgeTab)}
      className="w-full max-w-[320px]"
    >
      <option value="Website">{t("tabs.website")}</option>
      <option value="File">{t("tabs.file")}</option>
      <option value="Text">{t("tabs.text")}</option>
    </Select>
  );
}
