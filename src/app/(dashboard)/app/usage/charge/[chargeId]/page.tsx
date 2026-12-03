"use client";

import { useQuery } from "convex/react";
import { useParams, useSearchParams } from "next/navigation";
import { Gauge } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { FactsList, type Fact } from "@/src/ui/components/screens/FactsList";
import { Notice } from "@/src/ui/components/screens/Notice";
import { DetailHeader } from "@/src/ui/components/screens/PageHeader";
import { describeLine, type StatementLine } from "../../_components/StatementTable";
import { UsageFrame, type UsageMenuId } from "../../_components/UsageFrame";
import { UsageWebsiteName } from "../../_components/UsageParts";
import { useUsageWords, type UsageWords } from "../../_components/usageWords";

/**
 * One charge's own page (docs/plans/active/usage-for-clients-plan-2026-11-23.md, row 3, board Charge), opened from
 * its row on the Statement, By work or By website: what the row's second line used to say. What it was for, the
 * website, the page, who and how, the credits, which month's plan paid and the balance after. Never a real cost.
 */

/** Where a line was opened from, for the way back: one of Usage's own pages, else the Statement. */
function backOf(from: string | null, words: UsageWords): { href: string; label: string; current: UsageMenuId } {
  const href = from && from.startsWith("/app/usage") && !from.startsWith("//") ? from : "/app/usage/statement";
  const path = href.split("?")[0];
  const id = new URLSearchParams(href.split("?")[1] ?? "");
  if (path === "/app/usage/work") return { href, label: words.t("menu.byWork"), current: `section:${id.get("section") ?? ""}` };
  if (path === "/app/usage/websites") return { href, label: words.t("menu.byWebsite"), current: `website:${id.get("website") ?? ""}` };
  if (path === "/app/usage") return { href, label: words.t("title"), current: "overview" };
  return { href, label: words.t("menu.statement"), current: "statement" };
}

export default function UsageChargePage() {
  const words = useUsageWords();
  const { chargeId } = useParams<{ chargeId: string }>();
  const back = backOf(useSearchParams().get("from"), words);
  const line = useQuery(api.creditUsage.usageCharge, chargeId ? { chargeId } : "skip");
  const described = line ? describeLine(line, words, words.platformName) : null;

  return (
    <UsageFrame
      current={back.current}
      month={false}
      header={(
        <DetailHeader
          back={{ label: back.label, href: back.href }}
          icon={<Gauge className="h-6 w-6 text-brand" />}
          title={described?.title ?? (line === undefined ? "…" : words.t("charge.missing"))}
          description={line ? aboutOf(line, words, described?.detail ?? "") : undefined}
        />
      )}
    >
      {line === null ? <Notice>{words.t("charge.missingDetail")}</Notice> : line ? <FactsList facts={factsOf(line, words, described?.user ?? "–", described?.how ?? "")} /> : null}
    </UsageFrame>
  );
}

/** The line under the title: what was asked or looked up, else what the work counted; a grant or an ending says its own. */
function aboutOf(line: StatementLine, words: UsageWords, detail: string): string | undefined {
  if (line.entry !== "charge") return detail || undefined;
  if (line.detail) return line.detail;
  return line.kind ? words.t(`units.${line.kind}`, { count: line.units }) : undefined;
}

function factsOf(line: StatementLine, words: UsageWords, user: string, how: string): Fact[] {
  const mono = (value: string) => <span className="font-mono">{value}</span>;
  const page = words.screen(line.screen) ?? line.page;
  const paidFrom = line.from.map((batch) => (batch.source === "plan" && batch.month
    ? words.t("charge.plan", { month: words.monthName(batch.month) })
    : batch.source === "pack" && batch.month
      ? words.t("charge.pack", { month: words.month(batch.month) })
      : batch.source === "extra"
        ? words.t("charge.extra", { date: words.dayMonth(batch.startsAt) })
        : words.t("charge.topUp", { date: words.date(batch.startsAt) })));
  return [
    { label: words.t("statement.columns.date"), value: mono(words.date(line.at)) },
    { label: words.t("statement.columns.time"), value: mono(words.time(line.at)) },
    ...(line.section ? [{ label: words.t("charge.section"), value: words.section(line.section) }] : []),
    ...(page ? [{ label: words.t("byWork.page"), value: page }] : []),
    ...(line.kind ? [{ label: words.t("websites.columns.website"), value: <UsageWebsiteName website={line.website} words={words} /> }] : []),
    ...(line.app ? [{ label: words.t("charge.app"), value: words.t(`charge.apps.${line.app}`) }] : []),
    { label: words.t("statement.columns.user"), value: user },
    { label: words.t("charge.how"), value: how },
    ...(line.out ? [{ label: words.t(line.counting ? "charge.counting" : "statement.columns.out"), value: mono(words.number(line.out)) }] : []),
    ...(line.in ? [{ label: words.t("statement.columns.in"), value: mono(words.number(line.in)) }] : []),
    ...(paidFrom.length > 0 ? [{ label: words.t(line.in > 0 ? "charge.paidBackTo" : "charge.paidFrom"), value: paidFrom.join(words.t("statement.and")) }] : []),
    ...(line.balance !== null ? [{ label: words.t("statement.columns.balance"), value: mono(words.number(line.balance)) }] : []),
  ];
}
