"use client";

import { useQuery } from "convex/react";
import { ChartColumn, GraduationCap, Globe, LayoutDashboard, MousePointerClick, ScanSearch, SearchCheck } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { openingOn, ukDay, type MenuPeriod } from "@/convex/utils/calendarPeriods";
import { MENU_FEATURES } from "@/convex/utils/coreModules";
import { SiteOnPageContext } from "@/src/hooks/useSiteIdOnPage";
import Header from "@/src/ui/components/layout/Header";
import { DatesMenu } from "@/src/ui/components/screens/DatesMenu";
import { PageHeader } from "@/src/ui/components/screens/PageHeader";
import { Select } from "@/src/ui/components/screens/Select";
import { useDateChoice } from "./sites/_components/useCalendarPeriod";
import { useSiteParam } from "./sites/_components/useSiteParam";
import { DashboardBing } from "./_dashboard/DashboardBing";
import { DashboardClarity } from "./_dashboard/DashboardClarity";
import { DashboardGoogleAnalytics } from "./_dashboard/DashboardGoogleAnalytics";
import { DashboardNumbers, DashboardReadingRoom, DashboardSection } from "./_dashboard/DashboardParts";
import { DashboardSearchConsole } from "./_dashboard/DashboardSearchConsole";
import { DashboardVisibility } from "./_dashboard/DashboardVisibility";

/**
 * The client Dashboard, the first screen a company's people see each day (docs/plans/active/dashboard-way-1-plan-2026-11-21.md,
 * Way 1 on the canvas "Dashboard, three ways"). The four numbers with their days; the Reading room's own front page; then a
 * section for each source the company has switched on, in Anthony's order: Search Console, Google Analytics, Visibility,
 * Microsoft Clarity, Bing Webmaster. A section switched off for the company, or for everyone, isn't on the page at all.
 *
 * Every chart is full width and there are no tables. The numbers add up the company's own websites, or the one the Website
 * menu picks; the charts show that website, or the first own one, through each section's real cards. Nobody is sent
 * anywhere from here, super admins included (Anthony, 21 November 2026).
 */
export default function AppDashboardPage() {
  const t = useTranslations("dashboard");
  const locale = useLocale();
  const workspace = useQuery(api.companies.getMyWorkspaceModules, {});
  const holds = useQuery(api.sites.listPickerHolds, {});
  const own = (holds ?? []).filter((hold) => hold.relationship === "OWNED");
  const [site, setSite] = useSiteParam<string>("site", "all");
  const chosen = own.find((hold) => hold.siteId === site)?.siteId as Id<"companyWebsites"> | undefined;
  const shown = (chosen ?? own[0]?.siteId) as Id<"companyWebsites"> | undefined;
  // This month, as every Dates menu opens (Anthony, 17 December 2026), or Last month on the 1st.
  const opening = openingOn(ukDay());
  const [choice, setChoice] = useDateChoice(null, opening);
  const period: MenuPeriod = choice.period === "custom" ? opening : choice.period;
  const on = (feature: string) => workspace?.enabledModules.includes(feature) ?? false;
  const today = new Date(`${ukDay()}T12:00:00Z`).toLocaleDateString(locale === "en" ? "en-GB" : locale, { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
  // Each part of the page, in Anthony's order, numbered down the page from 01 by the bar over it. A source switched off
  // for the company isn't on the page, and the numbers close up behind it.
  const parts = [
    "readingRoom",
    ...(shown ? [
      on(MENU_FEATURES.searchConsole) && "searchConsole",
      on(MENU_FEATURES.googleAnalytics) && "googleAnalytics",
      on(MENU_FEATURES.visibility) && "visibility",
      on(MENU_FEATURES.clarity) && "clarity",
      on(MENU_FEATURES.bingWebmaster) && "bing",
    ] : []),
  ].filter(Boolean);
  const numberOf = (key: string) => parts.indexOf(key) + 1;

  return (
    <div className="flex flex-col gap-9">
      <Header />
      <PageHeader
        divider
        icon={<LayoutDashboard className="h-[22px] w-[22px] text-brand" />}
        title={t("title")}
        description={t("description", { day: today })}
        action={(
          <div className="flex flex-wrap items-center gap-3">
            {own.length > 1 ? (
              <Select
                chip={{ label: t("website.label"), choice: chosen ? own.find((hold) => hold.siteId === chosen)?.host ?? null : t("website.all") }}
                value={chosen ?? "all"}
                onChange={setSite}
                aria-label={t("website.label")}
              >
                <option value="all">{t("website.all")}</option>
                {own.map((hold) => <option key={hold.siteId} value={hold.siteId}>{hold.host}</option>)}
              </Select>
            ) : null}
            <DatesMenu value={{ period }} newest={null} custom={false} onChange={(next) => setChoice(next)} />
          </div>
        )}
      />

      {shown ? (
        <SiteOnPageContext.Provider value={shown}>
          <DashboardNumbers period={period} siteId={chosen} firstSite={shown} websites={chosen ? own.filter((hold) => hold.siteId === chosen).map((hold) => hold.host) : own.map((hold) => hold.host)} />
        </SiteOnPageContext.Provider>
      ) : null}

      <DashboardSection number={numberOf("readingRoom")} title={t("sections.readingRoom")} line={t("sections.readingRoomLine")} icon={<GraduationCap />}>
        <DashboardReadingRoom />
      </DashboardSection>
      {/* Each source's part only behind that source's switch (src/section-gate-drift.test.ts). */}
      {shown ? (
        <SiteOnPageContext.Provider value={shown}>
          {on(MENU_FEATURES.searchConsole) ? (
            <DashboardSection number={numberOf("searchConsole")} title={t("sections.searchConsole")} icon={<SearchCheck />}>
              <DashboardSearchConsole siteId={shown} />
            </DashboardSection>
          ) : null}
          {on(MENU_FEATURES.googleAnalytics) ? (
            <DashboardSection number={numberOf("googleAnalytics")} title={t("sections.googleAnalytics")} icon={<ChartColumn />}>
              <DashboardGoogleAnalytics siteId={shown} period={period} />
            </DashboardSection>
          ) : null}
          {on(MENU_FEATURES.visibility) ? (
            <DashboardSection number={numberOf("visibility")} title={t("sections.visibility")} icon={<Globe />}>
              <DashboardVisibility siteId={shown} />
            </DashboardSection>
          ) : null}
          {on(MENU_FEATURES.clarity) ? (
            <DashboardSection number={numberOf("clarity")} title={t("sections.clarity")} icon={<MousePointerClick />}>
              <DashboardClarity siteId={shown} period={period} />
            </DashboardSection>
          ) : null}
          {on(MENU_FEATURES.bingWebmaster) ? (
            <DashboardSection number={numberOf("bing")} title={t("sections.bing")} icon={<ScanSearch />}>
              <DashboardBing siteId={shown} period={period} />
            </DashboardSection>
          ) : null}
        </SiteOnPageContext.Provider>
      ) : null}
    </div>
  );
}
