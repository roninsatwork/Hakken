"use client";

import { useQuery } from "convex/react";
import { AlertTriangle, Check, Loader2, Minus } from "lucide-react";
import { useTranslations } from "next-intl";

import { api } from "@/convex/_generated/api";

import { GovernanceActivity } from "./GovernanceActivity";
import { CompactList } from "@/src/ui/components/screens/CompactList";
import { Notice } from "@/src/ui/components/screens/Notice";
import { SectionBar } from "@/src/ui/components/screens/SectionBar";

/**
 * What needs a person, right now — and what the AI has actually been doing.
 *
 * Built last on purpose. A dashboard drawn over an empty register is a
 * screenshot rather than a product, so this waited until the register filled
 * itself and the ratings restrained something.
 *
 * Every figure links to the records behind it. A number with nowhere to go is
 * decoration, and decoration on a compliance screen is worse than a blank one —
 * it suggests a check nobody is actually doing.
 *
 * The checks alone were not enough to read. Every one of them counts a problem,
 * so a healthy estate rendered as a page of noughts and the screen looked like
 * it had failed to load — Anthony, 2026-08-06: *"its factual and boring."* The
 * activity above them is the same record read the other way round: not what is
 * wrong, but what happened. The checks stay where they are, below it, because
 * they are still the part that asks for something.
 *
 * See docs/plans/active/governance-and-trust-plan.md.
 */
export function GovernanceDashboard() {
  const t = useTranslations("admin.governance.dashboard");
  const dashboard = useQuery(api.governanceDashboard.getGovernanceDashboard);

  if (dashboard === undefined) {
    return (
      <div className="flex items-center justify-center p-8">
        <Loader2 className="h-5 w-5 animate-spin text-brand" aria-hidden="true" />
      </div>
    );
  }

  const settled = dashboard.attention === 0;

  return (
    <div className="flex flex-col gap-9">
      {/* Amber for attention, plain for settled. Never red against green: the words carry the meaning, and the colour
          only draws the eye. A notice, not a box of its own (the new look). */}
      <Notice tone={settled ? "done" : "warning"}>
        <span className="font-medium text-foreground">{settled ? t("settled") : t("attention", { count: dashboard.attention })}</span>{" "}
        {t("systems", { count: dashboard.systems })}
      </Notice>

      <GovernanceActivity riskMix={dashboard.riskMix} systems={dashboard.systems} />

      <section className="flex flex-col gap-[22px]">
        <SectionBar number={6} title={t("checksTitle")} />
        {/* Each check a row that opens its own page, in one thin line: no box per check. */}
        <CompactList
          framed
          rows={dashboard.checks}
          // The checks are fixed, so the list is never empty.
          empty={null}
          rowKey={(check) => check.key}
          rowLink={{ href: (check) => check.href, label: (check) => t(`checks.${check.key}.label`) }}
          columns={[
            {
              key: "check",
              cell: (check) => {
                const needsAttention = check.state === "NEEDS_ATTENTION";
                const notSetUp = check.state === "NOT_SET_UP";
                return (
                  <span className="flex items-start gap-2.5">
                    <span className={`mt-0.5 ${needsAttention ? "text-warning" : "text-secondary"}`} aria-hidden="true">
                      {needsAttention ? <AlertTriangle className="h-4 w-4" /> : notSetUp ? <Minus className="h-4 w-4" /> : <Check className="h-4 w-4" />}
                    </span>
                    <span className="flex min-w-0 flex-col">
                      <span className="text-[13px] font-medium text-foreground">{t(`checks.${check.key}.label`)}</span>
                      <span className="mt-0.5 text-[12px] leading-relaxed text-secondary">
                        {/* Three states and only one is a problem. "Nothing here needs you" is not the same claim as
                            "this is good". */}
                        {notSetUp
                          ? t(`checks.${check.key}.notSetUp`)
                          : needsAttention
                            ? t(`checks.${check.key}.attention`, { count: check.count ?? 0 })
                            : t(`checks.${check.key}.settled`)}
                      </span>
                      {check.key === "retention" && dashboard.retentionTooShort.length > 0 ? (
                        <span className="mt-1 text-[12px] text-warning">{dashboard.retentionTooShort.join(", ")}</span>
                      ) : null}
                    </span>
                  </span>
                );
              },
            },
            {
              key: "count",
              align: "right",
              className: "w-20",
              cell: (check) =>
                typeof check.count === "number" ? (
                  <span className={`font-mono text-[15px] ${check.state === "NEEDS_ATTENTION" ? "text-warning" : "text-foreground"}`}>
                    {check.count}
                  </span>
                ) : null,
            },
          ]}
        />
      </section>
    </div>
  );
}
