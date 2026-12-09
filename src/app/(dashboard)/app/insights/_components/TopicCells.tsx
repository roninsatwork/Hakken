"use client";

import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Tooltip } from "@/src/ui/components/screens/Tooltip";
import { andList, formatNumber } from "../../sites/_components/siteFormat";

/**
 * The Topics screens' table cells, as the canvas drew them (`main.tsx.txt`): a heading that says what it means on
 * hover, figures in mono, a quiet dash for a figure there isn't.
 */

/** A heading that shows what it means in the app's tooltip, below it, with a dotted line saying there's one to see. */
export function HeadingHint({ words, hover }: { words: string; hover: string }) {
  return (
    <Tooltip side="below" label={hover} className="relative inline-flex normal-case">
      <span tabIndex={0} className="uppercase underline decoration-dotted decoration-muted/40 underline-offset-4">{words}</span>
    </Tooltip>
  );
}

export const NARROW = "w-px whitespace-nowrap";
export const NAME_COLUMN = "w-full max-w-0 min-w-[160px]";

export const fmt = (value: number) => formatNumber(Math.round(value));
export const pct = (share: number | null) => (share === null ? "–" : share > 0 && share < 0.005 ? "<1%" : `${Math.round(share * 100)}%`);

export const mono = (text: string, quiet = false) => <span className={`font-mono text-[12px] ${quiet ? "text-muted" : "text-foreground"}`}>{text}</span>;

/** A figure there isn't, saying why on hover. */
/**
 * A name with no page of its own, cut to one line with the whole of it on hover: a topic or a keyword, since their
 * pages went on 9 December 2026 (Anthony: "remove the detail pages for the sub topics down").
 */
export const plainName = (text: string) => <span title={text} className="block truncate text-[13px] text-foreground">{text}</span>;

export const quietDash = (hover: string) => <span className="text-[13px] text-muted" title={hover}>–</span>;

/** "a, b and c", with no comma before the last. */
export { andList };

/**
 * The tracked website with the most of something, one line however many tie (Anthony, 6 December 2026: "i only want
 * one line here, i hate 2 lines in hero boxes"): tied websites are counted on the line and named in the app's hover.
 */
export function RivalName({ hosts }: { hosts: readonly string[] }): ReactNode {
  const t = useTranslations("insights.topics.common");
  if (hosts.length <= 1) return <>{hosts[0] ?? ""}</>;
  return (
    <Tooltip label={andList(hosts)}>
      <span tabIndex={0} className="underline decoration-dotted underline-offset-2">{t("trackedTied", { count: hosts.length })}</span>
    </Tooltip>
  );
}
