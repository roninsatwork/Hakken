"use client";

import { useQuery } from "convex/react";
import { useSearchParams } from "next/navigation";
import { Gauge } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { FactsList } from "@/src/ui/components/screens/FactsList";
import { Notice } from "@/src/ui/components/screens/Notice";
import { DetailHeader } from "@/src/ui/components/screens/PageHeader";
import { UsageFrame } from "../../_components/UsageFrame";
import { UsageWebsiteName } from "../../_components/UsageParts";
import { useUsageWords } from "../../_components/usageWords";
import { checkKey } from "../checkKey";

/**
 * A scheduled check's own page (docs/plans/active/usage-for-clients-plan-2026-11-23.md, row 7, board Check), opened
 * from its row on Coming up: what Coming up's table no longer shows. Who set it up, the credits each run uses, the
 * next run's time, how often it runs, and what it'll use to the month's end and next month.
 */
export default function UsageCheckPage() {
  const words = useUsageWords();
  const key = useSearchParams().get("key");
  const data = useQuery(api.creditUsage.usageComingUp, {});
  const check = data?.checks.find((item) => checkKey(item) === key);
  const back = { label: words.t("comingUp.title"), href: "/app/usage/coming-up" };
  const mono = (value: string) => <span className="font-mono">{value}</span>;

  return (
    <UsageFrame
      current="comingUp"
      month={false}
      header={(
        <DetailHeader
          back={back}
          icon={<Gauge className="h-6 w-6 text-brand" />}
          title={check ? check.title ?? words.kind(check.kind) : data === undefined ? "…" : words.t("check.missing")}
          description={check ? check.website?.host ?? words.t("websites.none") : undefined}
        />
      )}
    >
      {data === null ? <Notice>{words.t("noCompany")}</Notice> : data !== undefined && !check ? <Notice>{words.t("check.missingDetail")}</Notice> : check ? (
        <FactsList
          facts={[
            ...(check.title ? [{ label: words.t("check.kind"), value: words.kind(check.kind) }] : []),
            { label: words.t("comingUp.columns.website"), value: <UsageWebsiteName website={check.website} words={words} /> },
            { label: words.t("comingUp.columns.often"), value: words.often(check.everyDays) },
            { label: words.t("comingUp.columns.next"), value: mono(words.when(check.nextAt)) },
            { label: words.t("comingUp.columns.setUpBy"), value: check.setUpBy ?? "–" },
            { label: words.t("comingUp.columns.each"), value: mono(words.number(check.each)) },
            { label: words.t("comingUp.columns.thisMonth"), value: check.toMonthEnd ? mono(words.number(check.toMonthEnd)) : "–" },
            { label: words.t("comingUp.columns.nextMonth"), value: mono(words.number(check.nextMonth)) },
          ]}
        />
      ) : null}
    </UsageFrame>
  );
}
