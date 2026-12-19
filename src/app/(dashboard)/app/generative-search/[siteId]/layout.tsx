"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "convex/react";
import { Sparkles } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { useTranslations } from "next-intl";
import Header from "@/src/ui/components/layout/Header";
import HakkenEmptyState from "@/src/ui/components/feedback/HakkenEmptyState";
import { AccessLevelProvider } from "@/src/ui/components/screens/AccessLevel";
import { Notice } from "@/src/ui/components/screens/Notice";
import { DetailHeader } from "@/src/ui/components/screens/PageHeader";
import { SeesStandIn } from "@/src/ui/components/screens/SeesStandIn";
import { useSeesSectionLinks } from "@/src/ui/components/screens/hakkenSeesStore";
import { StatusLabel } from "@/src/ui/components/screens/StatusLabel";
import { TagLabel } from "@/src/ui/components/screens/TagLabel";
import { TitleSwitch } from "@/src/ui/components/screens/TitleSwitch";
import { formatDateTime } from "@/src/lib/dates";
import { openingPeriod, ukDay } from "@/convex/utils/calendarPeriods";
import { SectionMenu } from "../../_components/SectionMenu";
import { WebsiteNotFound, useWebsiteWasOpen } from "../../_components/WebsiteNotFound";
import { SiteDateRange } from "../../sites/_components/SiteDateRange";
import { formatDay } from "../../sites/_components/siteFormat";
import { heldIcon } from "../../sites/_components/siteGroups";
import { SiteMark } from "../../sites/_components/SiteMark";
import { OpeningPeriodContext } from "../../sites/_components/useCalendarPeriod";
import { useSite, useSiteId } from "../../sites/_components/useSite";
import { sharedSiteQuery } from "../../sites/_components/useSiteParam";
import { LoadingBlock } from "@/src/ui/components/screens/LoadingBlock";

/**
 * Generative Search's pages, in its menu's order. Mentions is the first; Share of voice joined it on 24 November 2026
 * (generative-search-share-of-voice-plan-2026-11-24.md, S1); the others join them one by one. Mentions carries the
 * count of answers naming you, as Visibility's menu did.
 */
const PAGES = [
  { id: "mentions", group: "answers", segment: "mentions", counted: true },
  // Businesses took in Share of voice and Visibility's Businesses recommended on 25 November 2026
  // (generative-search-four-pages-plan-2026-11-25.md, F1). Share of voice's address forwards here.
  { id: "businesses", group: "answers", segment: "businesses", counted: false },
  // Your pages took in Visibility's Sources cited and Read but not cited the same day (F3).
  { id: "yourPages", group: "answers", segment: "your-pages", counted: false },
  // Fan-out queries joined them on 24 November 2026 (generative-search-fan-out-plan-2026-11-24.md, F1).
  { id: "fanOut", group: "answers", segment: "fan-out", counted: false },
  // Your own questions (generative-search-ask-plan-2026-11-25.md, A3): ask AI assistants one now, and the questions asked
  // at every check. Both open with no questions set up, as that's how a company adds its first.
  { id: "ask", group: "questions", segment: "ask", counted: false },
  { id: "tracked", group: "questions", segment: "tracked", counted: false },
  // The questions a website's buyers would ask, asked at every check (generative-search-buyer-questions-plan-2026-12-04.md,
  // B3). They need no questions of the company's own.
  { id: "buyerQuestions", group: "questions", segment: "buyer-questions", counted: false },
  // Brand radar's three pages moved here from Visibility on 26 November 2026, keeping their names, in a group of their
  // own (brand-radar-generative-search-plan-2026-11-26.md). They read Google's AI Overviews for real searches, not the
  // company's own questions, so they open with none set up.
  { id: "brandRadar", group: "brandRadar", segment: "brand-radar", counted: false },
  { id: "brandRadarWebsites", group: "brandRadar", segment: "brand-radar/websites", counted: false },
  { id: "brandRadarGaps", group: "brandRadar", segment: "brand-radar/gaps", counted: false },
] as const;

/** The menu's groups, in its order. */
const GROUPS = ["answers", "questions", "brandRadar"] as const;

/** The pages that need no questions of the company's own: asking its first, and Brand radar's Google searches. */
const OPEN_WITHOUT_QUESTIONS: ReadonlySet<string> = new Set(["ask", "tracked", "buyerQuestions", "brandRadar", "brandRadarWebsites", "brandRadarGaps"]);

/**
 * One website in Generative Search (docs/plans/active/generative-search-mentions-plan-2026-11-24.md, G1; drawn as
 * `docs/plans/assets/generative-search-mentions/Mentions.dc.html`): the standard website header, back to the
 * section's list, the switch between the company's own websites, when it was last checked and the dates; then the
 * section's own menu beside the page. The website is read through the company's own hold: another company's answers
 * exactly as a missing one does.
 */
export default function GenerativeSiteLayout({ children }: { children: React.ReactNode }) {
  // Anyone in the company changes its questions and searches here, but people who can only read: the kit's buttons hide
  // for them (clients-make-their-own-changes-plan-2026-12-05.md). The backend refuses them whatever a screen shows.
  const me = useQuery(api.users.getMe);
  return (
    <AccessLevelProvider role={me?.role} policy="app">
      <GenerativeSiteFrame>{children}</GenerativeSiteFrame>
    </AccessLevelProvider>
  );
}

function GenerativeSiteFrame({ children }: { children: React.ReactNode }) {
  const t = useTranslations("generativeSearch");
  const ts = useTranslations("sites.site");
  const tsu = useTranslations("sites.setup");
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const siteId = useSiteId();
  const site = useSite();
  const wasOpen = useWebsiteWasOpen(siteId, Boolean(site));
  // Only the dates travel to another website or page; a page's own filters stay on it.
  const query = sharedSiteQuery(params);
  // A question's own page opens on top of Mentions, as a record does: its own header leads back, with no website header
  // or menu beside it (generative-search-question-plan-2026-11-25.md, Q1; drawn so on 25 November 2026).
  // A business and one of your pages open the same way, on top of Businesses and Your pages
  // (generative-search-four-pages-plan-2026-11-25.md, F2 and F4).
  // A question you asked opens the same way, on top of Ask AI assistants (generative-search-ask-plan-2026-11-25.md, A2).
  // Brand radar's four pages open the same way, on top of its three (brand-radar-generative-search-plan-2026-11-26.md).
  // A buyer question opens the same way, on top of Buyer questions (generative-search-buyer-questions-plan-2026-12-04.md, B3).
  // Adding or changing a search or a question is a page with fields, and opens the same way, on top of Fan-out queries and
  // Tracked questions (clients-make-their-own-changes-plan-2026-12-05.md).
  const records = [
    "mentions/question", "businesses/business", "your-pages/page", "ask/question", "buyer-questions/question", "brand-radar/question", "brand-radar/website", "brand-radar/page", "brand-radar/search",
    "fan-out/add", "fan-out/change", "tracked/add", "tracked/change",
  ];
  // The whole address, not its start: Brand radar's "websites" begins with its record "website".
  const recordPath = (record: string) => `/app/generative-search/${siteId}/${record}`;
  const onRecord = records.some((record) => pathname === recordPath(record) || pathname.startsWith(`${recordPath(record)}/`));
  // A record draws no menu, so it hands its eye the menu's pages itself, as the menu does on every other page: somewhere
  // for its "Do first" steps to point. Without them every step was dropped for linking nowhere, and a website's, a page's
  // and a search's answers came out with no "Do first" at all (Brand radar's presses, 26 November 2026).
  useSeesSectionLinks(onRecord ? PAGES.map((page) => ({ label: t(`menu.pages.${page.id}`), href: `/app/generative-search/${siteId}/${page.segment}${query}` })) : null);

  if (site === undefined) {
    return (
      <>
        <Header />
        <LoadingBlock className="h-24" />
      </>
    );
  }
  if (site === null) {
    return (
      <>
        <Header />
        <WebsiteNotFound siteId={siteId} wasOpen={wasOpen} icon={Sparkles} title={t("site.notFoundTitle")} description={t("site.notFoundDescription")} />
      </>
    );
  }

  if (onRecord) {
    return (
      <OpeningPeriodContext.Provider value={openingPeriod(site.latestDay, site.heldFrom, ukDay())}>
        <Header />
        <div className="flex flex-col gap-9 pb-8">{children}</div>
      </OpeningPeriodContext.Provider>
    );
  }

  const own = site.holds.filter((hold) => hold.relationship === "OWNED");
  // The longest address that matches: Brand radar's Overview is the start of its other two pages' addresses.
  const current = [...PAGES].sort((left, right) => right.segment.length - left.segment.length)
    .find((page) => pathname.startsWith(`/app/generative-search/${siteId}/${page.segment}`))?.id ?? "mentions";
  const named = site.counts.aiNamed === null || site.counts.aiAsked === null ? null : `${site.counts.aiNamed}/${site.counts.aiAsked}`;

  return (
    <OpeningPeriodContext.Provider value={openingPeriod(site.latestDay, site.heldFrom, ukDay())}>
      <Header />
      <div className="flex flex-col gap-9 pb-8">
        <DetailHeader
          layout="compact"
          back={{ label: t("site.back"), href: `/app/generative-search${query}` }}
          icon={<SiteMark host={site.host} iconUrl={heldIcon(site.holds, { siteId: site.siteId })} owned={site.relationship === "OWNED"} />}
          title={
            own.length > 1 ? (
              <TitleSwitch
                label={site.host}
                aria-label={t("site.switch")}
                value={siteId}
                onChange={(next) => router.push(`/app/generative-search/${next}/${PAGES.find((page) => page.id === current)?.segment ?? "mentions"}${query}`)}
              >
                {own.map((hold) => <option key={hold.siteId} value={hold.siteId}>{hold.host}</option>)}
              </TitleSwitch>
            ) : site.host
          }
          pills={
            <>
              <TagLabel>{site.relationship === "OWNED" ? ts("ownedFrom", { place: site.placeLabel }) : ts("competitorFrom", { place: site.placeLabel })}</TagLabel>
              {site.checked && site.lastCheckedAt ? (
                <StatusLabel tone="success">{ts("lastChecked", { when: formatDateTime(site.lastCheckedAt) })}</StatusLabel>
              ) : site.checked && site.latestDay ? (
                <StatusLabel tone="success">{ts("lastCheckedDay", { day: formatDay(site.latestDay) })}</StatusLabel>
              ) : (
                <StatusLabel tone="neutral">{ts("notChecked")}</StatusLabel>
              )}
            </>
          }
          action={<SiteDateRange custom />}
        />

        <div className="grid grid-cols-1 gap-8 lg:grid-cols-[240px_minmax(0,1fr)]">
          <aside className="lg:sticky lg:top-4 lg:self-start">
            <SectionMenu
              label={t("menu.label")}
              currentId={current}
              openAtFirst={[...GROUPS]}
              groups={GROUPS.map((group) => ({
                id: group,
                label: t(`menu.groups.${group}`),
                items: PAGES.filter((page) => page.group === group).map((page) => ({ id: page.id, label: t(`menu.pages.${page.id}`), href: `/app/generative-search/${siteId}/${page.segment}${query}`, count: page.counted ? named : null })),
              }))}
            />
          </aside>
          <section className="flex min-w-0 flex-col gap-3">
            {/* Every page here reads the website's questions: with none set up it says so once, in place of an empty
                page, and with every one paused it keeps what came in before and says nothing new is coming, as
                Visibility's AI answers pages do. */}
            {!site.counts.questionsSetUp && !OPEN_WITHOUT_QUESTIONS.has(current) ? (
              <HakkenEmptyState icon={Sparkles} title={tsu("questions.title")} description={tsu("questions.body")} />
            ) : (
              <>
                {site.counts.questionsPaused ? <Notice tone="warning">{tsu("questions.paused")}</Notice> : null}
                <SeesStandIn section="generativeSearch" siteId={siteId} />
                {children}
              </>
            )}
          </section>
        </div>
      </div>
    </OpeningPeriodContext.Provider>
  );
}
