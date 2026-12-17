"use client";

import { useState, type ReactNode } from "react";
import { cn } from "@/src/ui/lib/utils";
import { Tooltip } from "@/src/ui/components/screens/Tooltip";
import { siteInitial } from "./siteGroups";

/**
 * A website's mark in the Sites lists: a filled square for one the company
 * owns, an outlined square for a competitor, so the two read apart at a glance.
 * A competitor's was a circle until the new look squared every shape (Anthony,
 * 17 December 2026: "Square them"). Inside
 * it, the website's icon (`convex/websiteIcons.ts`) — or its letter, where no
 * icon was found or the icon will not load. Its host is always written beside
 * it, so the mark is decoration.
 *
 * The icon sits inset on the tile rather than filling it: a dark icon would
 * otherwise vanish into a dark page, and the tile keeps its shape.
 */
export function SiteMark({
  host,
  owned,
  small = false,
  iconUrl = null,
}: {
  host: string;
  owned: boolean;
  small?: boolean;
  iconUrl?: string | null;
}) {
  const [broken, setBroken] = useState<string | null>(null);
  const icon = iconUrl && iconUrl !== broken ? iconUrl : null;
  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex shrink-0 items-center justify-center overflow-hidden font-semibold text-foreground",
        owned ? "bg-foreground/10" : "border border-line-control",
        small ? "h-5 w-5 text-[10px]" : "h-8 w-8 text-[13px]",
      )}
    >
      {icon ? (
        // eslint-disable-next-line @next/next/no-img-element -- a small `data:` image sent with the list; next/image adds nothing here
        <img
          src={icon}
          alt=""
          className={cn("object-contain", small ? "h-3.5 w-3.5" : "h-5 w-5")}
          loading="lazy"
          onError={() => setBroken(icon)}
        />
      ) : (
        siteInitial(host)
      )}
    </span>
  );
}

/**
 * A website named in a table or list cell, its small mark before its name —
 * as the lists of competitors write one. `children` is the name when it is
 * more than the host: a link to its record, or "You (host)".
 */
export function MarkedHost({
  host,
  owned,
  iconUrl = null,
  children,
}: {
  host: string;
  owned: boolean;
  iconUrl?: string | null;
  children?: ReactNode;
}) {
  return (
    <span className="flex min-w-0 items-center gap-2">
      <SiteMark host={host} iconUrl={iconUrl} owned={owned} small />
      {children ?? <span className="truncate">{host}</span>}
    </span>
  );
}

/**
 * Several websites as a row of their small marks, each naming itself on hover (Generative Search's Mentions, the
 * rivals an answer named; generative-search-mentions-plan-2026-11-24.md, G4). The row is as wide as its marks: up to
 * nine fit a table cell, and it never takes a fixed width (Anthony, 24 November 2026: "it should not be fixed it
 * grow"). Nothing to show is the kit's quiet dash.
 */
export function SiteMarks({
  sites,
  label,
  most,
}: {
  sites: ReadonlyArray<{ key: string; host: string; owned: boolean; iconUrl?: string | null }>;
  /** What a mark's hover says: its website, and anything more about it. */
  label: (site: { key: string; host: string }) => string;
  /**
   * The most marks drawn, the rest a count: "+4", naming each on hover, so a row stays one line however many websites
   * an answer cites (Brand radar's AI Overview gaps, 26 November 2026: an AI Overview cites up to nine).
   */
  most?: number;
}) {
  if (sites.length === 0) return <span className="font-mono text-[12px] text-muted">–</span>;
  const shown = most === undefined ? sites : sites.slice(0, most);
  const rest = sites.slice(shown.length);
  return (
    <span data-part="site-marks" className="flex items-center gap-1.5">
      {shown.map((site) => (
        <Tooltip key={site.key} label={label(site)}>
          <span tabIndex={0} className="inline-flex"><SiteMark small host={site.host} owned={site.owned} iconUrl={site.iconUrl ?? null} /></span>
        </Tooltip>
      ))}
      {rest.length > 0 ? (
        <Tooltip label={rest.map(label).join(", ")}>
          <span tabIndex={0} className="font-mono text-[12px] text-secondary">{`+${rest.length}`}</span>
        </Tooltip>
      ) : null}
    </span>
  );
}

/**
 * Websites by name: each one's mark and its address, side by side, wrapping onto more lines as needed. For a short
 * list said in full, such as the websites an AI Overview cites at the top of Google (Brand radar's search page,
 * 26 November 2026). A row in a table uses `SiteMarks`, which keeps to one line.
 */
export function SiteNames({ hosts, own }: { hosts: readonly string[]; own?: string }) {
  if (hosts.length === 0) return <span className="text-[13px] text-muted">–</span>;
  return (
    <span data-part="site-names" className="flex flex-wrap items-center gap-x-6 gap-y-2">
      {hosts.map((host) => (
        <span key={host} className="flex items-center gap-2 text-[13px] text-foreground"><SiteMark small host={host} owned={host === own} />{host}</span>
      ))}
    </span>
  );
}
