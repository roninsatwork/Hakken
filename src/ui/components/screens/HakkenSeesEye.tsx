"use client";

import { useEffect, useId, useMemo, useRef, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { useMutation, useQuery } from "convex/react";
import { Eye } from "lucide-react";
import { useTranslations } from "next-intl";
import { api } from "@/convex/_generated/api";
import { seesKey, seesPath } from "@/convex/utils/seesAsk";
import { OPENING_PERIOD } from "@/convex/utils/calendarPeriods";
import { useSystemSettings } from "@/src/context/SystemSettingsContext";
import { cn } from "@/src/ui/lib/utils";
import { Button } from "./Button";
import { SeesPanel } from "./SeesPanel";
import { SeesChatFoot, SeesChatLog, useSeesChat } from "./SeesChat";
import { findingWords } from "@/convex/utils/sees/findings";
import { pageDataFor, pageFigureLines } from "@/convex/utils/sees/pageData";
import { pageFindings } from "@/convex/utils/sees/pageFindings";
import { seesScreenFor, seesWrites } from "@/convex/utils/sees/screens";
import type { SeesAsk } from "./HakkenSees";
import type { Id } from "@/convex/_generated/dataModel";
import { claimEye, closeSees, forgetSeesThreads, noteAsked, toggleSees, useDrawsEye, useSectionLinks, useSeesAsked, useSeesBox, useSeesNew, useSeesOpen, useSeesParts, withSeesParts } from "./hakkenSeesStore";

/**
 * The eye in the top bar that opens What Hakken sees — option 7 on the
 * canvas of 2026-10-29 (sees-header-and-rolling-dates-plan.md, part one;
 * Anthony: "i think i like the eyes"), moved from beside the page title to
 * the top bar on 2026-10-30 (the Conversions canvas: "could the What Hakken
 * sees icon sit here and have page context"): a bordered 38px button with
 * the eye in the brand colour, then how many of the box's steps are new
 * ("2 new") until the bubble has been opened on this advice. No tooltip
 * (Anthony, 2026-10-30, "remove it": at the top of the page it opened under
 * the browser's toolbar); clicking it opens the panel over the page (`SeesPanel`, in place of the bubble since 2026-10-31)
 * (`SeesBubble`) and leaves the eye pressed; clicking again, a click
 * anywhere else or Escape closes it.
 *
 * A page that hands over its figures (`SeesBox.ask`) has them sent to the
 * Insights team when the bubble opens (sees-conversion-specialist-plan-2026-10-30.md
 * S2, S11, S12): the panel shows what the press is doing while the team
 * writes, then the team's words, kept until the page's figures change, a day at most; a team that could not
 * answer leaves the rule's words standing. Every other page shows the
 * rule's words at once.
 *
 * The top bar (`Header`) is the one place that draws it, and it draws itself
 * only once the screen's box has published something — so no screen wires it
 * up, and a screen with nothing to say has no eye. `claimEye` keeps one eye
 * on screen should two bars ever mount. The words and the look are read only
 * once there is a box, so a screen without one costs nothing.
 */
export function HakkenSeesEye() {
  const id = useId();
  useEffect(() => claimEye(id), [id]);
  const draws = useDrawsEye(id);
  const box = useSeesBox();
  const open = useSeesOpen();
  const fresh = useSeesNew();
  const holder = useRef<HTMLSpanElement>(null);
  const askSees = useMutation(api.seesAsk.askSees);
  const refreshSees = useMutation(api.seesAsk.refreshSees);
  const pathname = usePathname() ?? "";
  // The screen's address with the record it is about (`?key=~fu`): each page's own screen keeps its own answer, and the
  // chat knows which page it is on. Read as the eye draws, as a page changing only its record republishes its box.
  const here = seesPath(pathname, typeof window === "undefined" ? "" : window.location.search);
  // A page that handed over its own figures (sees-every-page-plan-2026-10-31.md): cut to what it shows first, and —
  // where pressing writes — asked of the team as a press, its links the rule's own steps and the page's.
  const page = box?.page;
  // Its panels that read their own figures (a table, a chart) add them under their names.
  const held = useSeesParts();
  // The section's own pages, from its menu: somewhere for every page's "Do first" steps to point (shared work 6).
  const section = useSectionLinks();
  const data = useMemo(() => withSeesParts(page?.data, held), [page?.data, held]);
  const pageData = useMemo(() => (data !== undefined ? pageDataFor(data, page?.screen) : null), [data, page?.screen]);
  // The website: the page's, else the one its figures are of (Insights opens on a website without naming it).
  const siteId = page?.siteId ?? (data !== undefined ? siteIdIn(data) : undefined);
  const derivedAsk = useMemo<SeesAsk | undefined>(() => {
    if (!page || !siteId || pageData === null || !seesWrites(page.screen) || page.writes === false) return undefined;
    const links = new Map<string, { label: string; href: string }>();
    for (const step of box?.steps ?? []) if (step.href.startsWith("/app/") && !step.external) links.set(step.href, { label: step.link, href: step.href });
    for (const link of page.links ?? []) links.set(link.href, { label: link.label, href: link.href });
    // Then the section's other pages, after the page's own, which know best where each thing gets looked into.
    for (const link of section) if (!links.has(link.href) && link.href.startsWith("/app/")) links.set(link.href, { label: link.label, href: link.href });
    const dates = datesOf(page);
    return {
      siteId, screen: page.screen, about: "", path: here, ...dates,
      facts: [], links: [...links.values()].slice(0, MOST_LINKS), data: pageData,
    };
  }, [page, siteId, pageData, here, box?.steps, section]);
  const ask = box?.ask ?? derivedAsk;
  const key = ask ? seesKey(ask) : null;
  // What the team said when asked for this key (the store's, outside React): "RESEARCHING" until its answer is saved,
  // "FAILED" when there is no team. Asked once per key, the first time the bubble opens on it.
  const asked = useSeesAsked();
  useEffect(() => {
    if (!open || !ask || !key || asked?.key === key) return;
    noteAsked(key, "RESEARCHING");
    // Nobody waits on the page: the answer arrives through the store, and a refusal leaves the rule's words standing.
    // A press that is refused, or answers nothing at all, reads as no team to ask.
    Promise.resolve(askSees(ask)).catch(() => null).then((reply) => noteAsked(key, reply?.status ?? "FAILED"));
  }, [open, key, asked?.key, ask, askSees]);
  const viewer = useQuery(api.users.getMe, open ? {} : "skip");
  const noCredits = Boolean(ask && asked?.key === key && asked.status === "NO_CREDITS");
  const answer = useQuery(api.seesAsk.seesAnswer, open && ask && key && asked?.key === key && asked.status !== "FAILED" && !noCredits ? { siteId: ask.siteId, key } : "skip");
  // The panel closes itself: Escape, its close button, or a click on the page behind it (SidePanel).
  // What the figures show: read at once on the Conversions screens; worked out here from any other page's own figures;
  // the words' own order once the team has written them.
  const conversionsPage = Boolean(box?.ask && box.ask.screen.startsWith("googleAnalytics."));
  const readsFindings = open && conversionsPage && box?.ask && !answer?.findings;
  const live = useQuery(api.seesFindings.seesFindings, readsFindings && box?.ask ? { siteId: box.ask.siteId, period: box.ask.period, device: box.ask.device, ...(box.ask.country ? { country: box.ask.country } : {}) } : "skip");
  const local = useMemo(() => (page && !conversionsPage && pageData !== null ? pageFindings(page.screen, pageData) : undefined), [page, conversionsPage, pageData]);
  // A press that found none saves none: the figures code finds here and now stand in.
  const read = answer?.status === "WRITTEN" && answer.findings && answer.findings.length > 0 ? answer.findings : conversionsPage ? live : local;
  const findings = Array.isArray(read) ? read : undefined;
  // Asking about the page: an Ask Hakken conversation for its website, started with the page as its starting point —
  // its address, what it is, its dates and, for a page Ask Hakken has no tool to read, its own figures.
  const shown = answer?.status === "WRITTEN" ? answer : null;
  const figures = useMemo(() => (page && pageData !== null ? pageFigureLines(page.screen, pageData) : []), [page, pageData]);
  const where = ask ?? (page ? datesOf(page) : null);
  const chat = useSeesChat({
    pageKey: key ?? box?.screen ?? null,
    ...(ask ? { siteId: ask.siteId } : siteId ? { siteId } : {}),
    startedOn: {
      path: ask?.path || here || box?.screen || "",
      about: ask?.about || (page ? seesScreenFor(page.screen)?.about ?? page.screen : box?.screen ?? ""),
      dates: where ? [where.from && where.to ? `${where.from} to ${where.to}` : where.period, where.country || null, where.device || null].filter(Boolean).join(", ") : "",
      findings: (findings ?? []).map(findingWords),
      said: shown ? [...shown.says, ...shown.steps.map((step) => step.words)] : [...(box?.says ?? []), ...(box?.steps ?? []).map((step) => step.words)],
      ...(figures.length > 0 ? { figures } : {}),
    },
  });
  // A super admin's refresh writes the words again now (`seesAsk.refreshSees`), on the page and dates in front of them,
  // and starts a new chat under them: the last one was about the old words, and stays in Ask Hakken's list.
  const refresh = viewer?.role === "SUPER_ADMIN" && ask && key
    ? () => {
      noteAsked(key, "RESEARCHING");
      forgetSeesThreads();
      chat.setDraft("");
      Promise.resolve(refreshSees(ask)).catch(() => null).then((reply) => noteAsked(key, reply?.status ?? "FAILED"));
    }
    : undefined;
  if (!draws || !box) return null;
  // The team's words when it has written them; "researching" while it writes; the rule's words otherwise.
  const team = answer?.status === "WRITTEN" ? answer : null;
  const researching = Boolean(ask && asked?.key === key && asked.status !== "FAILED" && !noCredits && !team && answer?.status !== "FAILED");
  const says = team ? team.says : box.says;
  const steps = team ? team.steps : box.steps;
  return (
    <SeesEye
      ref={holder}
      open={open}
      fresh={fresh}
      count={box.steps.length}
      onClick={toggleSees}
      bubbleId={`${id}-bubble`}
      bubble={<SeesPanel id={`${id}-bubble`} open={open} onClose={closeSees} says={says} steps={steps} researching={researching} {...(answer?.stages ? { stages: answer.stages } : {})} {...(refresh ? { onRefresh: refresh } : {})} noCredits={noCredits} written={Boolean(team)} {...(team && LIVE.test(page?.screen ?? box.screen) ? { writtenAt: team.writtenAt } : {})} {...(box.name ? { name: box.name } : {})} {...(team?.advice ? { advice: team.advice } : {})} {...(box.linked ? { linked: box.linked } : {})} {...(findings ? { findings } : {})} chat={<SeesChatLog chat={chat} />} foot={<SeesChatFoot chat={chat} />} onAskAbout={(words) => chat.setDraft(words)} />}
    />
  );
}

/**
 * The website a page's figures are of: the `siteId` its answers carry — on the answer, on the answers it gathers, or on
 * their rows — when they all name the same one; none when they name several (Insights over every website writes
 * nothing, as a press is always for one website) or none.
 */
function siteIdIn(data: unknown): Id<"companyWebsites"> | undefined {
  const named = new Set<string>();
  const look = (value: unknown, depth: number) => {
    if (!value || typeof value !== "object" || depth > 2) return;
    if (Array.isArray(value)) {
      for (const item of value.slice(0, 50)) look(item, depth + 1);
      return;
    }
    const own = (value as { siteId?: unknown }).siteId;
    if (typeof own === "string") named.add(own);
    for (const inner of Object.values(value as Record<string, unknown>)) if (inner && typeof inner === "object") look(inner, depth + 1);
  };
  look(data, 0);
  return named.size === 1 ? ([...named][0] as Id<"companyWebsites">) : undefined;
}

/** A page whose figures change by the minute: its written words say when they were written (decision 3, Live). */
const LIVE = /^googleAnalytics\.live$/;

/** Places a press may point its steps at: the page's own, then its section's pages (Visibility's menu holds 30). */
const MOST_LINKS = 36;

/** The sections whose screens carry the dates menu, each opening on Last month (calendar-periods-plan.md rule 6). */
const DATED = /^(googleAnalytics|searchConsole|bing|clarity|visibility|generativeSearch)\./;

/**
 * A page's dates, country and device: as it gave them, else from its address, where every section keeps its date
 * menu's choice (`?period=lastMonth`, `?from=…&to=…`, `?country=`, `?device=`), so a press is keyed to what is shown.
 * A screen on its opening period keeps none in its address: it is keyed by that period, never by none, so the writer
 * is told the dates it shows (page-screen-redo-plan-2026-11-03.md). The eye is drawn outside the section, so the page
 * brings the period its section opened on (`opening`): This month since 17 December 2026, once the source has a day of it.
 */
function datesOf(page: { screen?: string; period?: string; opening?: string; from?: string | null; to?: string | null; country?: string; device?: string }) {
  const query = typeof window === "undefined" ? new URLSearchParams() : new URLSearchParams(window.location.search);
  const from = page.from ?? query.get("from");
  const to = page.to ?? query.get("to");
  return {
    period: page.period ?? query.get("period") ?? (page.screen && DATED.test(page.screen) ? (page.opening ?? OPENING_PERIOD) : ""),
    ...(from ? { from } : {}),
    ...(to ? { to } : {}),
    country: page.country ?? query.get("country") ?? "",
    device: page.device ?? query.get("device") ?? "",
  };
}

/** The eye as drawn: pressed while the bubble is open, the count beside it while its steps are new, the bubble under it. */
export function SeesEye({ ref, open, fresh, count, onClick, bubble, bubbleId }: {
  ref?: React.Ref<HTMLSpanElement>;
  open: boolean;
  fresh: boolean;
  count: number;
  onClick: () => void;
  /** The open bubble, drawn under the eye; the kit draws one to show it. */
  bubble?: ReactNode;
  bubbleId?: string;
}) {
  const t = useTranslations("ui.hakkenSees");
  const { platformName } = useSystemSettings();
  return (
    <span ref={ref} data-part="sees-eye" className="relative inline-flex shrink-0 items-center gap-3 text-[13px] font-normal tracking-normal">
      <Button
        variant="ghost"
        aria-label={t("title", { platformName })}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-controls={open ? bubbleId : undefined}
        onClick={onClick}
        className={cn(
          // Square, 34px, in a thin line: the new look's top bar (docs/design-system/components/Header).
          "inline-flex h-[34px] w-[34px] shrink-0 items-center justify-center border p-0 transition-colors",
          open ? "border-line-control bg-foreground/[0.06]" : "border-line bg-transparent hover:bg-foreground/[0.04]",
        )}
      >
        <Eye className="h-4 w-4 text-foreground" aria-hidden="true" />
      </Button>
      {fresh ? <span className="text-foreground">{t("new", { count })}</span> : null}
      {bubble}
    </span>
  );
}
