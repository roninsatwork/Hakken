"use client";

import { useMutation, useQuery } from "convex/react";
import { useState } from "react";
import { Coins, Gauge } from "lucide-react";
import { useLocale } from "next-intl";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { useAdminAction } from "@/src/hooks/useAdminAction";
import { formatExactGBP } from "@/src/lib/currency";
import { Button } from "@/src/ui/components/screens/Button";
import { DataTable } from "@/src/ui/components/screens/DataTable";
import { Notice } from "@/src/ui/components/screens/Notice";
import { PageHeader, PagePrimaryAction } from "@/src/ui/components/screens/PageHeader";
import { SaveError } from "@/src/ui/components/screens/SaveControls";
import { Select } from "@/src/ui/components/screens/Select";
import { FieldLabel, SettingsCard } from "@/src/ui/components/screens/SettingsCard";
import { TableBar } from "@/src/ui/components/screens/TableBar";
import { UsageFrame } from "../_components/UsageFrame";
import { useUsageWords } from "../_components/usageWords";
import { dayMonth, monthName, monthOnly, shortDay } from "@/src/lib/creditWords";

/**
 * Usage → Credits (plans-and-credit-packs-plan-2026-12-02.md, the Credits board): the company's monthly pack and asking
 * for another from the 1st, an extra pack for this month, and the credits each pack has added.
 */
export default function UsageCreditsPage() {
  const words = useUsageWords();
  const locale = useLocale();
  const data = useQuery(api.creditPacks.myCredits, {});
  const ask = useMutation(api.creditPacks.askForPack);
  const action = useAdminAction({ scope: "usage-credits" });
  const [monthly, setMonthly] = useState<string | null>(null);
  const [extra, setExtra] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");

  const packLabel = (pack: { priceGBP: number; credits: number }) => words.t("credits.packOption", { price: formatExactGBP(pack.priceGBP), credits: words.number(pack.credits) });
  const monthlyValue = monthly ?? data?.monthlyPack?.packId ?? data?.packs[0]?.packId ?? "";
  const extraValue = extra ?? data?.packs[0]?.packId ?? "";
  const startsOn = data ? dayMonth(data.nextPackAt, locale) : "";
  const invoiceMonth = data ? monthOnly(data.nextPackAt, locale) : "";
  const rowName = (row: { source: string; month: string | null; day: string }) =>
    row.source === "pack" && row.month ? monthName(row.month, locale) : words.t("credits.extraRow", { date: shortDay(Date.parse(`${row.day}T12:00:00Z`), locale) });
  const term = search.trim().toLowerCase();
  const rows = data?.batches.filter((row) => !term || rowName(row).toLowerCase().includes(term));

  const send = async (kind: "monthly" | "extra", packId: string) => {
    if (!packId) return;
    setError("");
    const outcome = await action.run(() => ask({ ask: kind, packId: packId as Id<"creditPacks"> }), {
      successMessage: words.t("credits.askedToast"),
      suppressErrorToast: true,
      fallbackMessage: words.t("credits.askFailed"),
    });
    if (!outcome.ok) setError(outcome.message ?? words.t("credits.askFailed"));
  };

  return (
    <UsageFrame
      current="credits"
      month={false}
      header={<PageHeader divider icon={<Gauge className="h-6 w-6 text-brand" />} title={words.t("credits.title")} description={words.t("credits.description")} />}
    >
      {data === null ? <Notice>{words.t("noCompany")}</Notice> : null}
      {data && !data.onPlan ? <Notice>{words.t("credits.noPlan")}</Notice> : null}
      {data?.requests.map((request) => (
        <Notice key={request.requestId}>
          {request.ask === "monthly"
            ? words.t("credits.askedMonthly", { price: formatExactGBP(request.priceGBP), date: dayMonth(request.at, locale), start: startsOn })
            : words.t("credits.askedExtra", { price: formatExactGBP(request.priceGBP), date: dayMonth(request.at, locale) })}
        </Notice>
      ))}
      {data?.onPlan ? (
        <>
          <SettingsCard title={words.t("credits.monthlyCard")}>
            <p className="text-[12px] leading-relaxed text-secondary">{words.t("credits.monthlyHint", { date: startsOn })}</p>
            <div className="flex flex-wrap items-end gap-3">
              <div className="flex flex-col gap-1.5">
                <FieldLabel htmlFor="monthly-pack">{words.t("credits.pack")}</FieldLabel>
                <Select id="monthly-pack" value={monthlyValue} onChange={setMonthly} className="w-[320px]">
                  {data.packs.map((pack) => <option key={pack.packId} value={pack.packId}>{packLabel(pack)}</option>)}
                </Select>
              </div>
              <PagePrimaryAction onClick={() => void send("monthly", monthlyValue)} disabled={action.isBusy() || monthlyValue === data.monthlyPack?.packId}>
                {words.t("credits.askMonthly")}
              </PagePrimaryAction>
            </div>
          </SettingsCard>
          <SettingsCard title={words.t("credits.extraCard")}>
            <p className="text-[12px] leading-relaxed text-secondary">{words.t("credits.extraHint", { month: invoiceMonth })}</p>
            <div className="flex flex-wrap items-end gap-3">
              <div className="flex flex-col gap-1.5">
                <FieldLabel htmlFor="extra-pack">{words.t("credits.extraPack")}</FieldLabel>
                <Select id="extra-pack" value={extraValue} onChange={setExtra} className="w-[320px]">
                  {data.packs.map((pack) => <option key={pack.packId} value={pack.packId}>{packLabel(pack)}</option>)}
                </Select>
              </div>
              <Button variant="quiet" onClick={() => void send("extra", extraValue)} disabled={action.isBusy()} className="px-3 py-2 text-[12px]">
                {words.t("credits.askExtra")}
              </Button>
            </div>
          </SettingsCard>
        </>
      ) : null}
      <SaveError>{error}</SaveError>
      <DataTable
        rows={rows}
        rowKey={(row) => row.batchId}
        empty={{ icon: <Coins className="h-8 w-8 text-muted/30" />, label: words.t("credits.empty") }}
        search={{ value: search, onChange: setSearch, placeholder: words.t("credits.search") }}
        cardHeader={<TableBar footer={{ isLoading: rows === undefined, totalCount: rows?.length ?? 0 }} noun="months" />}
        columns={[
          { key: "month", header: words.t("credits.columns.month"), className: "min-w-[160px]", cell: (row) => <span className="block truncate text-[13px] text-foreground" title={rowName(row)}>{rowName(row)}</span> },
          { key: "pack", header: words.t("credits.columns.pack"), align: "right", cell: (row) => <span className="font-mono text-[12px] tabular-nums">{row.priceGBP === null ? "–" : formatExactGBP(row.priceGBP)}</span> },
          { key: "credits", header: words.t("credits.columns.credits"), align: "right", cell: (row) => <span className="font-mono text-[12px] tabular-nums">{words.number(row.granted)}</span> },
          { key: "left", header: words.t("credits.columns.left"), align: "right", cell: (row) => <span className="font-mono text-[12px] tabular-nums">{words.number(row.left)}</span> },
          { key: "ends", header: words.t("credits.columns.ends"), cell: (row) => <span className="whitespace-nowrap text-[12px] text-secondary">{shortDay(row.endsAt, locale)}</span> },
        ]}
      />
    </UsageFrame>
  );
}
