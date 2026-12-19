"use client";

import type { KeyboardEvent, ReactNode } from "react";
import { useTranslations } from "next-intl";
import type { FunctionReturnType } from "convex/server";
import { api } from "@/convex/_generated/api";
import type { Doc, Id } from "@/convex/_generated/dataModel";
import {
  AlignLeft,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FileText,
  Globe,
  Loader2,
  RefreshCw,
  Trash2,
  Upload,
  Wrench,
} from "lucide-react";
import { Button, buttonClasses } from "@/src/ui/components/screens/Button";
import { Notice } from "@/src/ui/components/screens/Notice";
import HakkenEmptyState from "@/src/ui/components/feedback/HakkenEmptyState";
import { InlineSearchInput } from "@/src/ui/components/screens/Table";
import { Field, TextAreaField } from "@/src/ui/components/screens/Field";
import { WriteButton } from "@/src/ui/components/screens/AccessLevel";
import { StatusLabel } from "@/src/ui/components/screens/StatusLabel";
import { formatDate } from "@/src/lib/dates";
import { KNOWLEDGE_ICON_BUTTON, type RenderInspectAction } from "./KnowledgeManagerSections";

/** A part's own heading here, in the small spaced capitals the kit's labels use. */
const PART_HEADING = "mb-4 text-[11px] font-medium uppercase tracking-[0.08em] text-secondary";

type KnowledgeDocument = Doc<"knowledgeDocuments">;
type KnowledgeDocumentId = Id<"knowledgeDocuments">;
type DocumentEvidence = FunctionReturnType<typeof api.knowledgeEvidence.getDocumentEvidenceForCompany>[number];

export function KnowledgeTextPanel({
  title,
  content,
  isSaving,
  onTitleChange,
  onContentChange,
  onSave,
}: {
  title: string;
  content: string;
  isSaving: boolean;
  onTitleChange: (value: string) => void;
  onContentChange: (value: string) => void;
  onSave: () => void;
}) {
  const t = useTranslations("ai.knowledge.manager");

  return (
    <div className="border border-line p-6">
      <h3 className={PART_HEADING}>{t("text.heading")}</h3>
      <div className="flex flex-col gap-4">
        <Field
          label={t("text.titleLabel")}
          type="text"
          value={title}
          onChange={(event) => onTitleChange(event.target.value)}
          placeholder={t("text.titlePlaceholder")}
        />
        <TextAreaField
          label={t("text.textLabel")}
          value={content}
          onChange={(event) => onContentChange(event.target.value)}
          placeholder={t("text.textPlaceholder")}
          rows={6}
          className="resize-y"
        />
        <div className="flex justify-end">
          <WriteButton
            onClick={onSave}
            disabled={isSaving || !title.trim() || !content.trim()}
            className={buttonClasses("brand")}
          >
            {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
            {t("text.addText")}
          </WriteButton>
        </div>
      </div>
    </div>
  );
}

export function KnowledgeWebsitePanel({
  error,
  url,
  onUrlChange,
  onUrlKeyDown,
  isMapping,
  isQueueing,
  mappedUrls,
  onQueueMappedUrls,
  isLoadingDocuments,
  groups,
  expandedGroups,
  onToggleGroup,
  searchTerms,
  onSearchTermChange,
  refreshingRoots,
  onRefreshRoot,
  onDeleteRoot,
  repairingDocumentIds,
  onRetryDocument,
  onDeleteDocument,
  renderInspectAction,
}: {
  error: string;
  url: string;
  onUrlChange: (value: string) => void;
  onUrlKeyDown: (event: KeyboardEvent<HTMLInputElement>) => void;
  isMapping: boolean;
  isQueueing: boolean;
  mappedUrls: string[];
  onQueueMappedUrls: () => void;
  isLoadingDocuments: boolean;
  groups: Record<string, KnowledgeDocument[]>;
  expandedGroups: Record<string, boolean>;
  onToggleGroup: (root: string) => void;
  searchTerms: Record<string, string>;
  onSearchTermChange: (root: string, value: string) => void;
  refreshingRoots: Record<string, boolean>;
  onRefreshRoot: (root: string) => void;
  onDeleteRoot: (root: string) => void;
  repairingDocumentIds: Record<string, boolean>;
  onRetryDocument: (documentId: KnowledgeDocumentId) => void;
  onDeleteDocument: (document: KnowledgeDocument) => void;
  renderInspectAction: RenderInspectAction;
}) {
  const t = useTranslations("ai.knowledge.manager");

  return (
    <div className="flex flex-col gap-6">
      <div className="border border-line p-6">
        <h3 className={PART_HEADING}>{t("website.heading")}</h3>
        {error && <Notice tone="problem" className="mb-4">{error}</Notice>}
        {/* The heading above says "Website URL", so the name is kept for a
            screen reader and not repeated on screen. A hidden label sits
            outside the flow, so the field is exactly as tall as its box
            and the state icon still centres on it. */}
        <div className="relative">
          <Field
            label={t("website.urlLabel")}
            type="text"
            value={url}
            onChange={(event) => onUrlChange(event.target.value)}
            onKeyDown={onUrlKeyDown}
            placeholder={t("website.urlPlaceholder")}
            disabled={isMapping || isQueueing}
            labelHidden
            className="pr-10"
          />
          {isMapping ? (
            <Loader2 className="absolute right-4 top-1/2 -translate-y-1/2 w-4 h-4 text-success animate-spin" />
          ) : (
            <CheckCircle2 className="absolute right-4 top-1/2 -translate-y-1/2 w-4 h-4 text-success scale-x-[-1]" />
          )}
        </div>

        {mappedUrls.length > 0 && (
          <div className="mt-4 flex flex-col gap-3">
            <div className="flex items-center justify-between text-[13px] text-secondary">
              <span>{t("website.found", { count: mappedUrls.length })}</span>
              <Button
                variant="brand"
                onClick={onQueueMappedUrls}
                disabled={isQueueing}
              >
                {isQueueing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
                {t("website.queueAll")}
              </Button>
            </div>
            <div className="max-h-[300px] overflow-y-auto border border-line text-[12px]">
              {mappedUrls.map((mappedUrl) => (
                <div key={mappedUrl} className="py-2 px-3 border-b border-line-faint last:border-0 truncate text-muted">
                  {mappedUrl}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <h3 className="text-[11px] font-medium uppercase tracking-[0.08em] text-secondary">{t("website.trained")}</h3>
          <p className="text-[12px] text-muted">
            {t("website.trainedHint")}
          </p>
        </div>

        {isLoadingDocuments && (
          <div className="py-12 flex justify-center">
            <Loader2 className="w-5 h-5 animate-spin text-brand" />
          </div>
        )}

        {!isLoadingDocuments && Object.keys(groups).length === 0 && (
          <HakkenEmptyState icon={Globe} title={t("website.emptyTitle")} description={t("website.emptyDescription")} />
        )}

        {!isLoadingDocuments && Object.entries(groups).map(([root, docs]) => {
          const isExpanded = expandedGroups[root];
          const searchTerm = searchTerms[root] ?? "";
          const normalizedSearchTerm = searchTerm.trim().toLowerCase();
          const visibleDocs = normalizedSearchTerm
            ? docs.filter((document) =>
                [document.sourceUrl, document.title]
                  .filter((value): value is string => Boolean(value))
                  .some((value) => value.toLowerCase().includes(normalizedSearchTerm))
              )
            : docs;
          const totalDocs = docs.length;
          const readyDocs = docs.filter((document) => document.status === "ready").length;
          const progressPct = totalDocs > 0 ? Math.round((readyDocs / totalDocs) * 100) : 0;
          const isRefreshing = refreshingRoots[root];

          return (
            <div key={root} className="flex flex-col border border-line overflow-hidden">
              <div className="flex items-center justify-between p-4">
                <div className="flex items-center gap-4">
                  <Globe className="w-4 h-4 text-secondary" />
                  <div className="flex flex-col gap-0.5">
                    <span className="text-[14px] font-medium text-foreground">{root}</span>
                    <div className="flex items-center gap-2 text-[11px] text-secondary">
                      <div className="w-24 h-1.5 bg-foreground/10 overflow-hidden">
                        <div className="h-full bg-brand transition-all duration-500 ease-in-out" style={{ width: `${progressPct}%` }} />
                      </div>
                      <span className="tabular-nums">{t("website.progress", { ready: readyDocs, total: totalDocs, pct: progressPct })}</span>
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  {/* Raw: the row's own icon button, as KNOWLEDGE_ICON_BUTTON draws it. */}
                  <button
                    type="button"
                    onClick={() => onRefreshRoot(root)}
                    disabled={isRefreshing}
                    title={t("website.refreshTitle")}
                    className={KNOWLEDGE_ICON_BUTTON}
                  >
                    <RefreshCw className={isRefreshing ? "animate-spin" : ""} />
                  </button>
                  <WriteButton
                    onClick={() => onDeleteRoot(root)}
                    title={t("website.deleteDomainTitle")}
                    className={`${KNOWLEDGE_ICON_BUTTON} hover:text-destructive`}
                  >
                    <Trash2 />
                  </WriteButton>
                  <Button variant="quiet" onClick={() => onToggleGroup(root)} aria-expanded={isExpanded} className="ml-2 flex items-center gap-1">
                    {t("website.pages", { count: totalDocs })} {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                  </Button>
                </div>
              </div>
              {isExpanded && (
                <div className="flex flex-col border-t border-line">
                  <div className="px-4 py-3 border-b border-line-faint">
                    <InlineSearchInput
                      value={searchTerm}
                      onChange={(next) => onSearchTermChange(root, next)}
                      placeholder={t("website.searchPlaceholder")}
                    />
                  </div>
                  <div className="p-2 text-[12px] font-medium text-secondary">
                    {normalizedSearchTerm
                      ? t("website.matching", { count: visibleDocs.length })
                      : t("website.list")}
                  </div>
                  {visibleDocs.length === 0 && (
                    <div className="px-4 py-8 text-[13px] text-secondary border-t border-line-faint">
                      {t("website.noSearchMatches")}
                    </div>
                  )}
                  {visibleDocs.map((document) => (
                    <div key={document._id} className="flex items-center justify-between py-2.5 px-4 hover:bg-foreground/[0.02] border-t border-line-faint group">
                      <a href={document.sourceUrl} target="_blank" rel="noreferrer" className="text-[13px] text-brand hover:underline truncate mr-4">
                        {document.sourceUrl}
                      </a>
                      <div className="flex items-center gap-3">
                        {document.status === "pending" && <StatusLabel tone="warning">{t("website.pending")}</StatusLabel>}
                        {document.status === "processing" && <StatusLabel tone="warning" icon="working">{t("website.processing")}</StatusLabel>}
                        {document.status === "failed" && <StatusLabel tone="danger">{t("website.failed")}</StatusLabel>}
                        {renderInspectAction(
                          document._id,
                          document,
                          `${KNOWLEDGE_ICON_BUTTON} opacity-50 group-hover:opacity-100`,
                        )}
                        {document.status === "failed" && (
                          <WriteButton
                            onClick={() => onRetryDocument(document._id)}
                            disabled={repairingDocumentIds[document._id]}
                            className={`${KNOWLEDGE_ICON_BUTTON} opacity-50 group-hover:opacity-100`}
                            title={t("actions.retryIngestion")}
                          >
                            {repairingDocumentIds[document._id] ? <Loader2 className="animate-spin" /> : <Wrench />}
                          </WriteButton>
                        )}
                        <WriteButton
                          onClick={() => onDeleteDocument(document)}
                          className={`${KNOWLEDGE_ICON_BUTTON} opacity-50 group-hover:opacity-100 hover:text-destructive`}
                          title={t("actions.deleteDocument")}
                        >
                          <Trash2 />
                        </WriteButton>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function KnowledgeFilesPanel({
  documents,
  isLoading,
  emptyDescription,
  evidenceByDocument,
  repairingDocumentIds,
  onUploadClick,
  onRetryDocument,
  onDeleteDocument,
  renderInspectAction,
}: {
  documents: KnowledgeDocument[];
  isLoading: boolean;
  emptyDescription: ReactNode;
  evidenceByDocument: Map<string, DocumentEvidence>;
  repairingDocumentIds: Record<string, boolean>;
  onUploadClick: () => void;
  onRetryDocument: (documentId: KnowledgeDocumentId) => void;
  onDeleteDocument: (document: KnowledgeDocument) => void;
  renderInspectAction: RenderInspectAction;
}) {
  const t = useTranslations("ai.knowledge.manager");

  return (
    <div className="flex flex-col gap-4">
      <div className="flex justify-end">
        <Button variant="brand" onClick={onUploadClick}>
          <Upload className="w-3.5 h-3.5" />
          {t("file.upload")}
        </Button>
      </div>

      {isLoading ? (
        <div className="py-24 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-brand" /></div>
      ) : documents.length === 0 ? (
        // HakkenEmptyState's look, drawn here because its words can hold a link, which the shared part's can't.
        <div className="flex flex-col items-center justify-center py-24 px-6 text-center">
          <FileText className="mb-3 h-[22px] w-[22px] text-muted" strokeWidth={1.75} aria-hidden="true" />
          <h3 className="text-[15px] font-semibold text-foreground mb-1.5">{t("file.emptyTitle")}</h3>
          <p className="text-[13px] text-secondary max-w-sm">
            {emptyDescription}
          </p>
        </div>
      ) : (
        <div className="flex flex-col mt-2 border-t border-line">
          {documents.map((document) => (
            <div key={document._id} className="py-4 border-b border-line-faint flex items-center justify-between group">
              <div className="flex items-center gap-4">
                <div className="flex items-center justify-center text-secondary">
                  {document.format === "text/plain" ? <AlignLeft className="w-5 h-5" /> : <FileText className="w-5 h-5" />}
                </div>
                <div className="flex flex-col gap-1">
                  <h4 className="text-[14px] font-bold text-foreground">{document.title}</h4>
                  <div className="flex items-center gap-2 text-[12px] text-muted">
                    <span>{formatDate(document.createdAt)}</span>
                    <span>*</span>
                    <span className="uppercase">{document.format?.split("/").pop()?.replace("vnd.openxmlformats-officedocument.wordprocessingml.document", "docx")}</span>
                  </div>
                  {(() => {
                    const evidence = evidenceByDocument.get(document._id as string);
                    if (!evidence) return null;
                    return (
                      <div className="flex items-center gap-2 text-[11px]">
                        <span className="text-info">{t("file.ratedHelpful", { count: evidence.positiveEvidence })}</span>
                        <span className="text-muted">·</span>
                        <span className="text-warning">{t("file.ratedNotRight", { count: evidence.negativeEvidence })}</span>
                      </div>
                    );
                  })()}
                </div>
              </div>

              <div className="flex items-center gap-4">
                {document.status === "processing" && (
                  <StatusLabel tone="warning" size="md" icon="working">
                    {t("file.ingesting")}
                  </StatusLabel>
                )}
                {document.status === "ready" && (
                  <StatusLabel tone="success" size="md">
                    {t("file.ready")}
                  </StatusLabel>
                )}
                {document.status === "failed" && (
                  <StatusLabel tone="danger" size="md">
                    {t("file.failed")}
                  </StatusLabel>
                )}

                {renderInspectAction(
                  document._id,
                  document,
                  `${KNOWLEDGE_ICON_BUTTON} opacity-0 group-hover:opacity-100`,
                )}

                {document.status === "failed" && (
                  <WriteButton
                    onClick={() => onRetryDocument(document._id)}
                    disabled={repairingDocumentIds[document._id]}
                    className={`${KNOWLEDGE_ICON_BUTTON} opacity-0 group-hover:opacity-100`}
                    title={t("actions.retryIngestion")}
                  >
                    {repairingDocumentIds[document._id] ? <Loader2 className="animate-spin" /> : <Wrench />}
                  </WriteButton>
                )}

                <WriteButton
                  onClick={() => onDeleteDocument(document)}
                  className={`${KNOWLEDGE_ICON_BUTTON} opacity-0 group-hover:opacity-100 hover:text-destructive`}
                  title={t("actions.deleteDocument")}
                >
                  <Trash2 />
                </WriteButton>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
