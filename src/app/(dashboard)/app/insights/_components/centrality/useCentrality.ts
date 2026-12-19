"use client";

import { useCallback, useMemo } from "react";
import { useTranslations } from "next-intl";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { useQueryOrFailed } from "@/src/hooks/useQueryOrFailed";
import { formatMonth } from "../../../sites/_components/siteFormat";
import { isUnsorted, joinedPages, kindColours, type CentralityPage, type CentralityRead } from "./centralityPages";

/**
 * What every Harmonic Centrality screen of a website reads: its pages' places and links, then their classifications and
 * Google clicks, which are Insights → Pages' own for the last whole month. The two are read apart, as the second changes
 * daily; the pages are handed over once both are in.
 */
export function useCentrality(siteId: Id<"companyWebsites">): {
  read: CentralityRead | "FAILED" | undefined;
  pages: CentralityPage[] | undefined;
  colours: ReadonlyMap<string, string>;
  nameOf: (kind: string) => string;
  month: string;
  clicksKept: boolean;
} {
  const tc = useTranslations("sites.common");
  const read = useQueryOrFailed(api.insightsCentrality.centralityPages, { siteId });
  const figuresRead = useQueryOrFailed(api.insightsCentrality.centralityFigures, { siteId });
  // Without them the map still draws, uncoloured, and the table has no Google clicks.
  const figures = figuresRead === "FAILED" ? null : figuresRead;
  const pages = useMemo(() => (read === undefined || read === "FAILED" || figures === undefined ? undefined : joinedPages(read, figures)), [read, figures]);
  const colours = useMemo(() => kindColours(pages ?? []), [pages]);
  const names = useMemo(() => new Map((figures?.kinds ?? []).map((kind) => [kind.value, kind.label])), [figures]);
  const nameOf = useCallback((kind: string) => names.get(kind) ?? (isUnsorted(kind) || !tc.has(`pageTypes.${kind}`) ? tc("notSorted") : tc(`pageTypes.${kind}`)), [names, tc]);
  return { read, pages, colours, nameOf, month: figures?.span ? formatMonth(figures.span.from.slice(0, 7)) : "", clicksKept: figures?.clicksKept === true };
}
