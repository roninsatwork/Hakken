"use client";

import { useTranslations } from "next-intl";

/**
 * A table's heading for impressions, short so a busy table fits a laptop's width (Anthony, 17 December 2026: "called
 * impressions IMPS"). Every table's heading capitals turn "Imps" into IMPS. The whole word is said to a screen reader,
 * and shown on hover, or what the column counts when a table says so.
 *
 * Only a table's heading is short. A figure box, a chart and a hover still say Impressions, and so does a download.
 */
export function ImpsHeading({ hover }: { hover?: string }) {
  const t = useTranslations("common.table");
  const word = t("impressions");
  return (
    <span title={hover ?? word}>
      <span aria-hidden="true">{t("imps")}</span>
      <span className="sr-only">{word}</span>
    </span>
  );
}
