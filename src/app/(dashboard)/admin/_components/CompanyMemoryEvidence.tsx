"use client";

import { BrainCircuit } from "lucide-react";
import { useTranslations } from "next-intl";

type CompanyMemoryEvidenceRow = {
  memoryId: string;
  title: string;
  category: string;
  confidence?: number;
  score?: number;
};

type CompanyMemoryEvidencePayload = {
  memories?: CompanyMemoryEvidenceRow[];
};

type CompanyMemoryEvidenceProps = {
  evidenceJson?: string;
};

function parseEvidence(evidenceJson?: string) {
  if (!evidenceJson) return [];

  try {
    const parsed = JSON.parse(evidenceJson) as CompanyMemoryEvidencePayload;
    return Array.isArray(parsed.memories) ? parsed.memories : [];
  } catch {
    return [];
  }
}

function formatPercent(value?: number) {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  return `${Math.round(Math.max(0, Math.min(1, value)) * 100)}%`;
}

export function CompanyMemoryEvidence({ evidenceJson }: CompanyMemoryEvidenceProps) {
  const t = useTranslations("admin.evidence");
  const memories = parseEvidence(evidenceJson);
  if (memories.length === 0) return null;

  return (
    <div className="mt-2 border border-line px-3 py-2">
      <div className="flex items-center gap-2 text-[11px] font-medium uppercase tracking-[0.08em] text-secondary">
        <BrainCircuit className="h-3.5 w-3.5 text-brand" aria-hidden="true" />
        {t("companyMemoryUsed")}
      </div>
      <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1.5">
        {memories.slice(0, 5).map((memory) => {
          const confidence = formatPercent(memory.confidence);

          return (
            <span
              key={memory.memoryId}
              className="inline-flex max-w-full items-center gap-2 text-[12px] text-foreground"
              title={memory.title}
            >
              <span className="text-secondary">{memory.category}</span>
              <span className="truncate">{memory.title}</span>
              {confidence && <span className="font-mono tabular-nums text-secondary">{confidence}</span>}
            </span>
          );
        })}
      </div>
    </div>
  );
}
