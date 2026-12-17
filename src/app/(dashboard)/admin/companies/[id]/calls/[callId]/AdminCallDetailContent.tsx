"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import type { FunctionReturnType } from "convex/server";
import { ArrowLeft, CheckSquare, Phone, UserRound } from "lucide-react";
import { useTranslations } from "next-intl";
import { api } from "@/convex/_generated/api";
import { useSystemSettings } from "@/src/context/SystemSettingsContext";
import { PageHeader } from "@/src/ui/components/screens/PageHeader";
import { SectionBar } from "@/src/ui/components/screens/SectionBar";

type Call = FunctionReturnType<typeof api.telephony.getCallForCompany>;

export default function AdminCallDetailContent({ call }: { call: Call }) {
  const t = useTranslations("calls");
  const { platformName } = useSystemSettings();

  if (call === null) {
    return (
      <div className="flex flex-col gap-4 pb-8">
        <BackLink label={t("back")} />
        <p className="text-[13px] text-secondary">{t("notFound")}</p>
      </div>
    );
  }

  const when = (timestamp: number) =>
    new Date(timestamp).toLocaleString([], {
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    });

  return (
    <div className="flex flex-col gap-9 pb-8">
      <BackLink label={t("back")} />

      <PageHeader
        icon={<Phone className="w-6 h-6 text-brand" />}
        title={<span className="font-mono">{call.fromNumber}</span>}
        description={
          <>
            {t("started")} {when(call.startedAt)}
            {call.endedAt ? ` · ${t("ended")} ${when(call.endedAt)}` : ""} ·{" "}
            {t(`status.${call.status}`)}
          </>
        }
      />

      {(call.matchedCustomerKey || call.taskId) && (
        <div className="flex flex-wrap gap-3">
          {call.matchedCustomerKey && (
            <span className="inline-flex items-center gap-2 text-[13px] text-foreground">
              <UserRound aria-hidden className="w-3.5 h-3.5 text-brand" />
              {/* One flex item, not three: the label, the colon and the value are
                  one sentence, and as separate children the row's `gap` pushes the
                  colon away from the word it belongs to. */}
              <span>{t("matchedCustomer")}: {call.matchedCustomerKey}</span>
            </span>
          )}
          {call.taskId && (
            <span className="inline-flex items-center gap-2 text-[13px] text-foreground">
              <CheckSquare aria-hidden className="w-3.5 h-3.5 text-brand" />
              {t("followUpTask")}
            </span>
          )}
        </div>
      )}

      {call.summary && (
        <section className="flex flex-col gap-[22px]">
          <SectionBar number={1} title={t("summary")} />
          <p className="text-[14px] leading-relaxed text-foreground">{call.summary}</p>
        </section>
      )}

      <section>
        <SectionBar number={call.summary ? 2 : 1} title={t("transcript")} />
        {call.turns.length === 0 ? (
          <p className="mt-[22px] text-[13px] text-secondary">{t("noTranscript")}</p>
        ) : (
          <ol className="mt-[22px] flex flex-col gap-3">
            {call.turns.map((turn, index) => (
              <li
                key={index}
                className={`max-w-[85%] border px-4 py-3 text-[14px] leading-relaxed text-foreground ${
                  turn.role === "CALLER" ? "self-start border-line-control" : "self-end border-line"
                }`}
              >
                <p className="mb-1 text-[11px] font-medium uppercase tracking-[0.08em] text-secondary">
                  {turn.role === "CALLER" ? t("caller") : t("hakken", { platformName })}
                </p>
                {turn.text}
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}

function BackLink({ label }: { label: string }) {
  const params = useParams();
  return (
    <Link
      href={`/admin/companies/${params.id}/calls`}
      className="inline-flex w-fit items-center gap-2 text-[13px] text-secondary transition-colors hover:text-foreground"
    >
      <ArrowLeft aria-hidden className="w-4 h-4" />
      {label}
    </Link>
  );
}
