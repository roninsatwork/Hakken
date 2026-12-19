"use client";

import { useParams, usePathname, useRouter } from "next/navigation";
import { useQuery } from "convex/react";
import { useFormatter, useTranslations } from "next-intl";
import { Globe } from "lucide-react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { MENU_FEATURES } from "@/convex/utils/coreModules";
import { Notice } from "@/src/ui/components/screens/Notice";
import { DetailHeader } from "@/src/ui/components/screens/PageHeader";
import { TitleSwitch } from "@/src/ui/components/screens/TitleSwitch";
import { SectionMenu, type SectionMenuGroup } from "../../../_components/SectionMenu";
import { settingsTrackingPath } from "../../../_components/trackingPaths";
import { SiteMark } from "../../../sites/_components/SiteMark";
import { LoadingBlock } from "@/src/ui/components/screens/LoadingBlock";

/** A page of a website's Settings, as its side menu names it. */
type SettingsPage = "names" | "topics" | "countries" | "collection" | "sitemap" | "classifications" | "classify" | "searches" | "websites" | "questions";

/**
 * Settings → Your websites → a website: its header, with the switch between the company's own websites, then its side
 * menu beside the page (Anthony, 5 December 2026: "why are you not using the secondary nav menu for these", then "we need
 * a secondary nav and now"), as a website's Visibility pages and every source's pages are laid out. One page each for
 * its names and business, key topics, countries, sitemap, Classifications, Classify pages and collection, and what's tracked for it: copies of
 * Visibility's and Generative Search's own tracked pages, which stay there too ("copy them, don't move them … ensure
 * people can also have it where you put it"), so nobody leaves Settings ("we need to stay inside the section").
 */
export default function YourWebsiteLayout({ children }: { children: React.ReactNode }) {
  const t = useTranslations("yourWebsites.site");
  const format = useFormatter();
  const router = useRouter();
  const pathname = usePathname();
  const siteId = useParams<{ siteId: string }>().siteId as Id<"companyWebsites">;
  const settings = useQuery(api.websiteSettings.mySiteSettings, { siteId });
  const websites = useQuery(api.websiteSettings.myWebsites, {});
  const sitemap = useQuery(api.websiteSitemaps.mySitemap, { siteId });
  const workspace = useQuery(api.companies.getMyWorkspaceModules);
  const back = { label: t("back"), href: "/app/settings/websites" };

  if (settings === undefined) {
    return <LoadingBlock className="h-24" label={t("loading")} />;
  }
  if (settings === null) {
    return (
      <>
        <DetailHeader back={back} icon={<Globe className="h-6 w-6 text-brand" />} title={t("back")} />
        <Notice>{t("notFound")}</Notice>
      </>
    );
  }

  const base = `/app/settings/websites/${siteId}`;
  const rest = pathname.slice(base.length);
  const current: SettingsPage = rest.startsWith("/topics") ? "topics"
    : rest.startsWith("/countries") ? "countries"
    : rest.startsWith("/collection") ? "collection"
      : rest.startsWith("/sitemap") ? "sitemap"
      : rest.startsWith("/classifications") ? "classifications"
        : rest.startsWith("/classify") ? "classify"
          : rest.startsWith("/tracked-searches") ? "searches"
            : rest.startsWith("/tracked-websites") ? "websites"
              : rest.startsWith("/tracked-questions") ? "questions"
                : "names";
  const own = websites?.find((row) => row.siteId === siteId);
  const number = (value: number | undefined) => (value === undefined ? null : format.number(value));
  // The pages its sitemap lists, or that there isn't one; nothing until it's been looked for.
  const sitemapCount = !sitemap || sitemap.state === "NOT_READ" ? null
    : sitemap.state === "FOUND" ? number(sitemap.pages)
      : sitemap.state === "NONE" ? t("pages.sitemapNone") : t("pages.sitemapNotFound");
  // Each tracked page is in the menu only while its section is on, as its copy here closes with it (`TrackedSectionGate.tsx`).
  const on = (section: string) => workspace?.enabledModules.includes(section) === true;
  const tracked = [
    ...(on(MENU_FEATURES.visibility) ? [
      { id: "searches", label: t("menu.trackedSearches"), href: settingsTrackingPath(siteId, "searches"), count: number(own?.searches) },
      { id: "websites", label: t("menu.trackedWebsites"), href: settingsTrackingPath(siteId, "websites"), count: number(own?.tracked) },
    ] : []),
    ...(on(MENU_FEATURES.generativeSearch) ? [
      { id: "questions", label: t("menu.trackedQuestions"), href: settingsTrackingPath(siteId, "questions"), count: number(own?.questions) },
    ] : []),
  ];
  const groups: SectionMenuGroup[] = [
    {
      id: "website",
      label: t("menu.website"),
      items: [
        { id: "names", label: t("menu.names"), href: base },
        // Only Insights uses key topics, so they close with it (`topics/layout.tsx`).
        ...(on(MENU_FEATURES.insights) ? [{ id: "topics", label: t("menu.topics"), href: `${base}/topics`, count: number(settings.keyTopics) }] : []),
        { id: "countries", label: t("menu.countries"), href: `${base}/countries`, count: number(settings.countries.length) },
        { id: "collection", label: t("menu.collection"), href: `${base}/collection` },
      ],
    },
    {
      id: "pages",
      label: t("pages.title"),
      items: [
        { id: "sitemap", label: t("pages.sitemap"), href: `${base}/sitemap`, count: sitemapCount },
        { id: "classifications", label: t("pages.classifications"), href: `${base}/classifications`, count: number(settings.classifications) },
        { id: "classify", label: t("pages.classify"), href: `${base}/classify`, count: number(settings.pages) },
      ],
    },
    // Settings' own copies of Visibility's and Generative Search's tracked pages, with their add, track and change pages.
    ...(tracked.length > 0 ? [{ id: "tracked", label: t("menu.tracked"), items: tracked }] : []),
  ];
  const ownSites = websites ?? [];

  return (
    <>
      <DetailHeader
        layout="compact"
        back={back}
        icon={<SiteMark host={settings.host} iconUrl={null} owned />}
        title={
          ownSites.length > 1 ? (
            <TitleSwitch label={settings.host} aria-label={t("menu.switch")} value={siteId} onChange={(next) => router.push(`/app/settings/websites/${next}${rest}`)}>
              {ownSites.map((site) => <option key={site.siteId} value={site.siteId}>{site.host}</option>)}
            </TitleSwitch>
          ) : settings.host
        }
      />
      {/* Beside the page only from 1,280 wide, as Usage's and Google Analytics' menus: under that it left the pages too narrow. */}
      <div className="grid grid-cols-1 gap-8 xl:grid-cols-[240px_minmax(0,1fr)]">
        <aside className="xl:sticky xl:top-4 xl:self-start">
          <SectionMenu label={t("menu.label", { host: settings.host })} groups={groups} currentId={current} openAtFirst={["website", "pages", "tracked"]} />
        </aside>
        <section className="flex min-w-0 flex-col gap-6">{children}</section>
      </div>
    </>
  );
}
