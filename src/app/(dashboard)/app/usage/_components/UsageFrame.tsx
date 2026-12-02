"use client";

import type { ReactNode } from "react";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import Header from "@/src/ui/components/layout/Header";
import { SectionMenu, type SectionMenuItem } from "../../_components/SectionMenu";
import { MonthPicker } from "./UsageParts";
import { useUsageMonth, useUsageWords } from "./usageWords";

/**
 * Every Usage page's frame (docs/plans/active/usage-for-clients-plan-2026-11-23.md, "What the section looks like"):
 * the page's own header, the month menu, then Usage's menu beside the page, as Google Analytics lays its own out. The
 * sidebar has one Usage item; this menu holds its pages, each section switched on and each website, with the month's
 * credits beside each.
 */

/** A menu item's id: one of Usage's own pages, a section or a website. */
export type UsageMenuId = "overview" | "comingUp" | "statement" | "credits" | `section:${string}` | `website:${string}`;

export const NOT_TIED = "none";

export function UsageFrame({ header, month = true, current, children }: {
  header: ReactNode;
  /** The month menu: every page but Coming up, which is always now and next month. */
  month?: boolean;
  current: UsageMenuId;
  children: ReactNode;
}) {
  return (
    <>
      <Header />
      <div className="flex flex-col gap-6 pb-8">
        {header}
        {month ? <div className="flex flex-wrap items-center gap-3"><MonthPicker /></div> : null}
        {/* Beside the page only from 1,280 wide, as Google Analytics' menu: under that it left the tables too narrow. */}
        <div className="grid grid-cols-1 gap-8 xl:grid-cols-[240px_minmax(0,1fr)]">
          <aside className="xl:sticky xl:top-4 xl:self-start">
            <UsageMenu current={current} />
          </aside>
          <section className="flex min-w-0 flex-col gap-6">{children}</section>
        </div>
      </div>
    </>
  );
}

/** Usage's menu: its pages, then By work and By website, each with the month's credits, biggest first. */
function UsageMenu({ current }: { current: UsageMenuId }) {
  const words = useUsageWords();
  const { month, withMonth } = useUsageMonth();
  const summary = useQuery(api.creditUsage.usageSummary, { month });
  const usage: SectionMenuItem[] = [
    { id: "overview", label: words.t("menu.overview"), href: withMonth("/app/usage") },
    { id: "comingUp", label: words.t("menu.comingUp"), href: "/app/usage/coming-up" },
    { id: "statement", label: words.t("menu.statement"), href: withMonth("/app/usage/statement") },
    // The company's monthly pack, asking for another and each pack's credits (plans-and-credit-packs-plan-2026-12-02.md).
    { id: "credits", label: words.t("menu.credits"), href: "/app/usage/credits" },
  ];
  const work: SectionMenuItem[] = (summary?.sections ?? []).map((row) => ({
    id: `section:${row.section}`,
    label: words.section(row.section),
    href: withMonth(`/app/usage/work?section=${row.section}`),
    count: words.number(row.credits + row.counting),
  }));
  const websites: SectionMenuItem[] = (summary?.websites ?? []).map((row) => {
    const key = row.website?.websiteId ?? NOT_TIED;
    return {
      id: `website:${key}`,
      label: row.website?.host ?? words.t("websites.none"),
      href: withMonth(`/app/usage/websites?website=${key}`),
      count: words.number(row.credits + row.counting),
    };
  });
  return (
    <SectionMenu
      label={words.t("title")}
      currentId={current}
      openAtFirst={["usage", "work", "websites"]}
      groups={[
        { id: "usage", label: words.t("title"), items: usage },
        ...(work.length > 0 ? [{ id: "work", label: words.t("menu.byWork"), items: work }] : []),
        ...(websites.length > 0 ? [{ id: "websites", label: words.t("menu.byWebsite"), items: websites }] : []),
      ]}
    />
  );
}
