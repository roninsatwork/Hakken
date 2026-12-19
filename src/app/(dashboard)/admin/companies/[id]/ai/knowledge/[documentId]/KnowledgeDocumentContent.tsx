"use client";

import { useState } from "react";
import Link from "next/link";
import { useMutation } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { Clock3, Database, ExternalLink, FileText, History, Loader2, Wrench } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { useTranslations } from "next-intl";
import type { Id } from "@/convex/_generated/dataModel";
import { formatDate } from "@/src/lib/dates";
import { useAdminAction } from "@/src/hooks/useAdminAction";
import { WriteButton } from "@/src/ui/components/screens/AccessLevel";
import { DetailHeader, BackRow } from "@/src/ui/components/screens/PageHeader";
import { StatusLabel } from "@/src/ui/components/screens/StatusLabel";
import { toneForStatus } from "@/src/ui/components/screens/statusTone";
import { TagLabel } from "@/src/ui/components/screens/TagLabel";
import { buttonClasses } from "@/src/ui/components/screens/Button";
import { Notice } from "@/src/ui/components/screens/Notice";
import { SectionBar } from "@/src/ui/components/screens/SectionBar";
import { FactsList } from "@/src/ui/components/screens/FactsList";
import { CodeBlock } from "@/src/ui/components/screens/CodeBlock";

type KnowledgeDocumentContentProps = {
  companyId: Id<"companies">;
  documentId: Id<"knowledgeDocuments">;
  inspection: Exclude<FunctionReturnType<typeof api.knowledge.inspectDocument>, undefined>;
};

function isEmbeddingUseCaseError(message: string | undefined) {
  return !!message && (
    message.includes("Configured embedding model does not support the embedding use case")
    || message.includes("Embedding generation currently requires a Google Vertex model")
  );
}

export function KnowledgeDocumentContent({
  companyId,
  documentId,
  inspection,
}: KnowledgeDocumentContentProps) {
  const t = useTranslations("admin.companyDetails.knowledgeDoc");
  const retryDocumentIngestion = useMutation(api.knowledge.retryDocumentIngestion);
  const action = useAdminAction({ scope: "admin-knowledge-document" });
  const [retryError, setRetryError] = useState("");
  const isRetrying = action.isBusy();

  const handleRetry = async () => {
    setRetryError("");
    const outcome = await action.run(() => retryDocumentIngestion({ documentId }), {
      suppressErrorToast: true,
      fallbackMessage: t("retryFailed"),
    });
    if (!outcome.ok) setRetryError(outcome.message);
  };

  const backHref = `/admin/companies/${companyId}/ai/knowledge`;
  const modelsHref = `/admin/companies/${companyId}/ai/models`;

  if (inspection === null) {
    return (
      <div className="flex flex-col gap-4 w-full pb-10">
        <BackRow label={t("back")} href={backHref} />
        <Notice>{t("notFound")}</Notice>
      </div>
    );
  }

  const document = inspection.document;
  const hasEmbeddingConfigError = isEmbeddingUseCaseError(document.lastIngestionError);

  return (
    <div className="flex flex-col gap-9 w-full pb-10">
      <DetailHeader
        back={{ label: t("back"), href: backHref }}
        icon={<FileText className="w-6 h-6 text-brand shrink-0" />}
        title={<span className="truncate">{document.title}</span>}
        pills={
          <>
            <StatusLabel
              // PROCESSING is not yet in the shared status map; keep its amber semantics.
              tone={document.status === "processing" ? "warning" : toneForStatus(document.status)}
              // The stored status word, which has no translation yet.
              className="capitalize"
            >
              {document.status}
            </StatusLabel>
            <TagLabel>{document.format}</TagLabel>
            <TagLabel>{t("sampledChunks", { count: inspection.chunkCount })}</TagLabel>
            {document.sourceUrl && (
              <a href={document.sourceUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 text-[13px] text-brand hover:underline break-all">
                <span>{document.sourceUrl}</span>
                <ExternalLink className="w-3.5 h-3.5 shrink-0" />
              </a>
            )}
          </>
        }
        action={
          <WriteButton
            type="button"
            onClick={handleRetry}
            disabled={isRetrying}
            className={buttonClasses("outline")}
          >
            {isRetrying ? <Loader2 className="w-4 h-4 animate-spin" /> : <Wrench className="w-4 h-4" />}
            {t("retryIngestion")}
          </WriteButton>
        }
      />

      {retryError && <Notice tone="problem">{retryError}</Notice>}

      {document.lastIngestionError && (
        <section className="flex flex-col gap-3">
          <Notice tone="problem">
            <span className="flex flex-col gap-2">
              <span className="font-medium">{t("ingestionFailed")}</span>
              <span className="whitespace-pre-wrap break-words text-[12px] text-secondary">{document.lastIngestionError}</span>
            </span>
          </Notice>
          {hasEmbeddingConfigError && (
            <Notice
              tone="warning"
              action={
                <Link href={modelsHref} className="text-[13px] font-medium text-foreground hover:text-brand">
                  {t("openAiModels")}
                </Link>
              }
            >
              {t("embeddingConfigIssue")}
            </Notice>
          )}
        </section>
      )}

      <FactsList
        className="border border-line px-5 py-4"
        facts={[
          {
            label: t("storedEmbedding"),
            value: (
              <span className="flex flex-col gap-1">
                <span className="font-semibold">{document.embeddingModelId || t("noStoredModel")}</span>
                <span className="text-[12px] text-secondary break-all">{document.embeddingProviderModelId || t("noProviderModel")}</span>
                <span className="text-[12px] text-muted">{document.embeddingDimensions ? t("dimensions", { count: document.embeddingDimensions }) : t("noDimensionsStored")}</span>
              </span>
            ),
          },
          {
            label: t("activeEmbedding"),
            value: (
              <span className="flex flex-col gap-1">
                <span className="font-semibold">{inspection.activeEmbeddingModel?.modelId || t("noActiveModel")}</span>
                <span className="text-[12px] text-secondary break-all">{inspection.activeEmbeddingModel?.providerModelId || t("noProviderModel")}</span>
                <span className="text-[12px] text-muted">{inspection.activeEmbeddingModel?.embeddingDimensions ? t("dimensions", { count: inspection.activeEmbeddingModel.embeddingDimensions }) : t("noDimensionsResolved")}</span>
              </span>
            ),
          },
          {
            label: t("timeline"),
            value: (
              <span className="flex flex-col gap-1 text-[12px] text-secondary">
                <span>{t("created", { date: formatDate(document.createdAt) })}</span>
                {document.lastQueuedAt && <span>{t("queued", { date: formatDate(document.lastQueuedAt) })}</span>}
                {document.lastIngestionStartedAt && <span>{t("started", { date: formatDate(document.lastIngestionStartedAt) })}</span>}
                {document.lastIngestedAt && <span>{t("fresh", { date: formatDate(document.lastIngestedAt) })}</span>}
              </span>
            ),
          },
        ]}
      />

      <Notice tone="warning">
        <span className="flex items-start gap-3">
          <Database className="w-4 h-4 mt-0.5 shrink-0 text-muted" aria-hidden="true" />
          <span>{inspection.safetyNotice}</span>
        </span>
      </Notice>

      {inspection.embeddingDrift && (
        <Notice tone="warning">
          <span className="flex flex-col gap-2">
            <span className="font-medium">{t("driftDetected")}</span>
            <span className="grid grid-cols-1 lg:grid-cols-2 gap-3 text-[12px] text-secondary">
              <span>{t("driftStored", { model: inspection.embeddingDrift.storedModelId || t("unknown"), dims: inspection.embeddingDrift.storedDimensions || "?" })}</span>
              <span>{t("driftActive", { model: inspection.embeddingDrift.activeModelId, dims: inspection.embeddingDrift.activeDimensions || "?" })}</span>
            </span>
          </span>
        </Notice>
      )}

      <section className="flex flex-col gap-[22px]">
        <SectionBar number={1} icon={<History />} title={t("historyTitle")} />
        {inspection.history.length === 0 ? (
          <div className="text-[13px] text-secondary">{t("noEvents")}</div>
        ) : (
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-x-6">
            {inspection.history.map((event) => (
              <div key={`${event.actionType}-${event.timestamp}`} className="border-b border-line-faint py-2.5 flex flex-col gap-1">
                <div className="flex items-center justify-between gap-3">
                  <div className="text-[13px] font-medium text-foreground first-letter:uppercase">{event.actionType.toLowerCase().replaceAll("_", " ")}</div>
                  <Clock3 className="w-3.5 h-3.5 text-muted shrink-0" />
                </div>
                <div className="flex flex-wrap gap-2 text-[12px] text-muted">
                  <span>{formatDate(event.timestamp)}</span>
                  {event.actorEmail && <span>{event.actorEmail}</span>}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="flex flex-col gap-[22px]">
        <SectionBar
          number={2}
          title={t("chunksTitle")}
          action={<TagLabel>{t("chunksShown", { count: inspection.chunks.length })}</TagLabel>}
        />
        {inspection.chunks.length === 0 ? (
          <div className="text-[13px] text-secondary">
            {t("noChunks")}
          </div>
        ) : (
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
            {inspection.chunks.map((chunk) => (
              <CodeBlock
                key={chunk.chunkId}
                className="max-h-64 min-w-0"
                label={`${t("chunkNumber", { number: chunk.index + 1 })} · ${t("chars", { count: chunk.characterCount })} · ${t("dimensions", { count: chunk.embeddingDimensions })}`}
                value={chunk.preview}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
