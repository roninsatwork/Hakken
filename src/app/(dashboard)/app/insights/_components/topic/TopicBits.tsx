"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { useQuery } from "convex/react";
import { useTranslations } from "next-intl";
import type { FunctionReturnType } from "convex/server";
import { api } from "@/convex/_generated/api";
import { Notice } from "@/src/ui/components/screens/Notice";
import { formatDayInWords } from "@/src/app/(dashboard)/app/sites/_components/siteFormat";
import { fmt } from "../TopicCells";
import type { TopicReady } from "./TopicScreen";

/**
 * Small parts the topic's boards share (the Topics canvas, `main.tsx.txt`): a page named in the words as a link, a
 * count of a total, a website named with "(you)", a chart with no key under it, and the line saying Google's results
 * aren't all in yet.
 */

/**
 * Every chart here has a hover naming each website, so the key under it is left off (Anthony, 6 December 2026: "i
 * dont want these labels if we have hover states on any chart"; the canvas hid it the same way, `hideChartKeys`).
 */
export const KEYLESS = "[&_.recharts-legend-wrapper]:hidden";

/** A page named in a sentence, opening its page. */
export function InlineLink({ href, children }: { href: string; children: ReactNode }) {
  return <Link href={href} className="text-info hover:underline">{children}</Link>;
}

/** A count of a total, "6 of 25", or a quiet dash for a part that isn't measured or has nothing to count yet. */
export function OfWords({ part }: { part: readonly number[] | undefined }) {
  const t = useTranslations("insights.topics.topic");
  if (!part || part.length < 2 || !part[1]) return <span className="text-muted">–</span>;
  return <>{t("of", { count: fmt(part[0]), total: fmt(part[1]) })}</>;
}

/** "6 of 25": a count of a total, each written as the page writes its numbers, or a dash for nothing to count. */
export function useOf() {
  const t = useTranslations("insights.topics.topic");
  return (count: number, total: number) => (total ? t("of", { count: fmt(count), total: fmt(total) }) : "–");
}

export type GoogleChecked = FunctionReturnType<typeof api.topicSerpScreens.topicGoogleChecked>;

/** How many of a topic's keywords have Google's results this month, and the day the rest come. Undefined while it loads. */
export function useGoogleChecked(ready: Pick<TopicReady, "siteId" | "topicKey">): GoogleChecked | undefined {
  return useQuery(api.topicSerpScreens.topicGoogleChecked, { siteId: ready.siteId, topicKey: ready.topicKey });
}

/**
 * The line over a board that reads Google's results, while some of the topic's keywords have none yet: they're bought
 * in the website's next monthly check (8 December 2026: AI Overviews said "0 of 0" for What is an MVP). Nothing once
 * every keyword has its results.
 */
export function GoogleNotIn({ checked, topic, host }: { checked: GoogleChecked | undefined; topic: string; host: string }) {
  const t = useTranslations("insights.topics.topic");
  if (!checked || checked.checked >= checked.keywords) return null;
  // The topic is named, as a subtopic's page shows the line too; with no check booked, it says what brings them.
  const day = checked.nextCheck ? formatDayInWords(checked.nextCheck) : null;
  const some = { count: fmt(checked.checked), total: fmt(checked.keywords), topic };
  const words = checked.checked === 0
    ? (day ? t("googleNotIn", { topic, day }) : t("googleNotInOff", { topic, host }))
    : (day ? t("googleSomeIn", { ...some, day }) : t("googleSomeInOff", { ...some, host }));
  return <Notice>{words}</Notice>;
}

/** A website as the charts name it: yours with "(you)". */
export function useNamed(own: string) {
  const t = useTranslations("insights.topics.common");
  return (host: string) => (host === own ? t("you", { host }) : host);
}
