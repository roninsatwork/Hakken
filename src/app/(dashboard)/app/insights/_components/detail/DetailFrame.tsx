"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Network, type LucideIcon } from "lucide-react";
import HakkenEmptyState from "@/src/ui/components/feedback/HakkenEmptyState";
import { buttonClasses } from "@/src/ui/components/screens/Button";
import { CheckedOn } from "../map/TopicMapParts";
import { checkedSpan, type CheckDays } from "../group/groupData";

/** Each detail screen's frame: the page's parts in the app's column, as the section's layout wraps it. */
export function DetailColumn({ children }: { children: ReactNode }) {
  return <div className="flex flex-col gap-6 pb-8">{children}</div>;
}

/** A part of the address, as `topicHrefs.ts` wrote it. */
export function useRouteKey(name: "groupKey"): string {
  const params = useParams<Record<string, string>>();
  const value = params?.[name] ?? "";
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

/** The days Visibility checked the places a page shows: the oldest and newest of the websites', and the newest alone. */
export type Checked = { span: { from: string; to: string } | null; day: string | null };

/** A build's checked days across every website it compared. */
export function checkedOfBuild(build: { rankedOn: string | null; checkDays?: ReadonlyArray<CheckDays> }): Checked {
  return { span: checkedSpan(build.checkDays, build.checkDays?.map((_, at) => at) ?? []), day: build.rankedOn };
}

/**
 * "Last checked 6 December", or "Checked between 27 November and 6 December" when the websites' latest checks fall on
 * different days. Every Topics page says the same, from the days the places were checked (8 December 2026: the topic
 * pages said the day the build finished, and the front the newest check alone).
 */
export function useLastChecked(checked: Checked): ReactNode {
  return <CheckedOn span={checked.span} day={checked.day} />;
}

/** A detail screen that can't be drawn, saying why in its place, with the way back to the page it opened from. */
export function EmptyState({ back, icon = Network, title, description }: { back?: { label: string; href: string }; icon?: LucideIcon; title: string; description: string }) {
  const action = back ? <Link href={back.href} className={buttonClasses("quiet")}>{back.label}</Link> : undefined;
  return <HakkenEmptyState icon={icon} title={title} description={description} action={action} />;
}

/** The same, as the whole screen. */
export function EmptyDetail(props: Parameters<typeof EmptyState>[0]) {
  return (
    <DetailColumn>
      <EmptyState {...props} />
    </DetailColumn>
  );
}
