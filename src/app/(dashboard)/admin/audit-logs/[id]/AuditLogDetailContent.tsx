"use client";

import { ShieldAlert } from "lucide-react";
import { useTranslations } from "next-intl";

import { BackRow, PageHeader } from "@/src/ui/components/screens/PageHeader";
import { FactsList } from "@/src/ui/components/screens/FactsList";
import { CodeBlock } from "@/src/ui/components/screens/CodeBlock";
import HakkenEmptyState from "@/src/ui/components/feedback/HakkenEmptyState";

export type AuditLogRow = {
  _id: string;
  actionType: string;
  actorName: string;
  entityId?: string;
  timestamp: number;
  metadata?: string;
};

/**
 * An audit record shows what happened, or it shows nothing.
 *
 * This screen used to fall back to four hand-written rows whenever the real
 * query came back empty — a super-admin enforcing a security policy, a user
 * deleted for a terms violation, each with a plausible actor, timestamp and
 * reference. On a quiet system, or a fresh one, an auditor read four events
 * that never happened. Convincing placeholder data is the wrong kind of
 * placeholder for a record whose entire purpose is to be trustworthy, and no
 * amount of labelling it "sample" would fix that, because the screen renders
 * one record at a time with nothing around it to carry the caveat.
 *
 * The empty path was already built and already worded: an id that matches
 * nothing shows "Log Not Found", which is both true and the same thing an
 * auditor needs to hear when a record has been purged. It simply could not be
 * reached while the fallback stood in front of it.
 */
export default function AuditLogDetailContent({ id, logs }: { id: string; logs: AuditLogRow[] }) {
  const t = useTranslations("admin.auditLogs.detailPage");
  const log = logs.find((entry) => entry._id === id);

  return (
    <div className="flex flex-col gap-6 w-full antialiased pb-20">
      <BackRow label={t("back")} href="/admin/governance/audit-trail" />

      {log ? (
        <div className="flex flex-col gap-8 mt-4">
          <PageHeader
            icon={<ShieldAlert className="w-6 h-6 text-brand" />}
            title={t("title")}
            description={t("subtitle", { id: log._id })}
          />

          {/* The record's facts, each name over its value, and the raw record in the kit's code block: no box behind
              either (docs/design-system/components/CodeBlock). */}
          <FactsList
            columns={2}
            facts={[
              { label: t("eventSignature"), value: <span className="font-mono text-[12px]">{log.actionType}</span> },
              { label: t("timestamp"), value: new Date(log.timestamp).toUTCString().replace("GMT", "UTC") },
              { label: t("executionActor"), value: log.actorName },
              { label: t("targetObject"), value: log.entityId ? <span className="font-mono text-[12px]">{log.entityId}</span> : t("unboundContext") },
            ]}
          />
          <CodeBlock
            label={t("decryptedPayload")}
            value={log.metadata ? JSON.stringify(JSON.parse(log.metadata), null, 2) : t("noMetadata")}
          />
        </div>
      ) : (
        <HakkenEmptyState icon={ShieldAlert} title={t("error.title")} description={t("error.message")} />
      )}
    </div>
  );
}
