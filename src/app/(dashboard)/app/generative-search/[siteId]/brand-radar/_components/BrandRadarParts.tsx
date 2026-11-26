"use client";

import { useSearchParams } from "next/navigation";
import { useMutation } from "convex/react";
import { useTranslations } from "next-intl";
import { Check, Plus } from "lucide-react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import {
  brandRadarGapsPath,
  brandRadarPagePath,
  brandRadarPath,
  brandRadarQuestionPath,
  brandRadarSearchPath,
  brandRadarWebsitePath,
  brandRadarWebsitesPath,
  generativeBusinessPath,
} from "@/convex/utils/generativeSearchPaths";
import { useAdminAction } from "@/src/hooks/useAdminAction";
import { RowActions, RowIconButton } from "@/src/ui/components/screens/Table";
import { Tooltip } from "@/src/ui/components/screens/Tooltip";
import { SiteMarks } from "../../../../sites/_components/SiteMark";
import { sharedSiteQuery } from "../../../../sites/_components/useSiteParam";

/**
 * What Brand radar's pages share (brand-radar-generative-search-plan-2026-11-26.md): where each row opens, keeping the
 * dates; who an AI Overview named, in Mentions' own groups; whether it cites you; and a row's track button.
 */

/** Where each of Brand radar's pages and records is, with the dates kept. */
export function useBrandRadarLinks(siteId: Id<"companyWebsites">) {
  const params = useSearchParams();
  const query = sharedSiteQuery(params);
  const more = query.replace(/^\?/, "&");
  return {
    overview: `${brandRadarPath(siteId)}${query}`,
    websites: `${brandRadarWebsitesPath(siteId)}${query}`,
    gaps: `${brandRadarGapsPath(siteId)}${query}`,
    question: (question: string) => `${brandRadarQuestionPath(siteId, question)}${more}`,
    website: (website: string) => `${brandRadarWebsitePath(siteId, website)}${more}`,
    page: (url: string) => `${brandRadarPagePath(siteId, url)}${more}`,
    search: (keyword: string) => `${brandRadarSearchPath(siteId, keyword)}${more}`,
    business: (business: string) => `${generativeBusinessPath(siteId, business)}${more}`,
  };
}

/** Who an AI Overview named for a question: Mentions' four groups (`generativeSearch.mentions.table.kinds`), in the order the Show menu lists them. */
export const WHO_KINDS = ["rivalsOnly", "none", "both", "youOnly"] as const;
export type WhoKind = (typeof WHO_KINDS)[number];
export const whoOf = (row: { you: number | null; rivals: readonly string[] }): WhoKind =>
  row.you !== null ? (row.rivals.length > 0 ? "both" : "youOnly") : row.rivals.length > 0 ? "rivalsOnly" : "none";

/** Whether a search's AI Overview cites you: it cites others, cites you, or Google showed none. */
export const BOX_KINDS = ["others", "you", "none"] as const;
export type BoxKind = (typeof BOX_KINDS)[number];
export const boxOf = (row: { overview: boolean; quotesYou: boolean }): BoxKind => (!row.overview ? "none" : row.quotesYou ? "you" : "others");

/** A figure people read at a glance: two figures that count, "about 400,000" rather than 396,213. */
export function roundAbout(value: number): number {
  if (value < 100) return value;
  const step = 10 ** (Math.floor(Math.log10(value)) - 1);
  return Math.round(value / step) * step;
}

/** The websites named or cited in a row, as marks, yours lit, the rest a count past `most`. */
export function NamedSites({ hosts, own, most, nameOf }: { hosts: readonly string[]; own: string; most?: number; nameOf?: (host: string) => string }) {
  return (
    <SiteMarks
      sites={hosts.map((host) => ({ key: host, host, owned: host === own }))}
      label={(site) => nameOf?.(site.host) ?? site.host}
      {...(most === undefined ? {} : { most })}
    />
  );
}

/**
 * A question's track button: AI assistants answer it at every check from then on, for the credits a check costs. A
 * question already tracked says so. Hidden from an account that can only read, as every row action is.
 */
export function TrackQuestionButton({ siteId, question, tracked, credits }: { siteId: Id<"companyWebsites">; question: string; tracked: boolean; credits: number }) {
  const t = useTranslations("generativeSearch.brandRadar.track");
  const track = useMutation(api.generativeAsk.trackQuestion);
  const action = useAdminAction({ scope: "brand-radar-track" });
  if (tracked) {
    return (
      <Tooltip label={t("tracked")}>
        <span tabIndex={0} className="inline-flex text-success"><Check className="h-4 w-4" aria-label={t("tracked")} /></span>
      </Tooltip>
    );
  }
  return (
    <RowActions alwaysVisible>
      <RowIconButton
        label={t("button", { question, credits })}
        onClick={() => {
          if (action.isBusy(question)) return;
          void action.run(() => track({ siteId, question }), { key: question, fallbackMessage: t("failed") });
        }}
      >
        <Plus className="h-4 w-4" />
      </RowIconButton>
    </RowActions>
  );
}
