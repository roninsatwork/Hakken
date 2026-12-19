"use client";

import { Network } from "lucide-react";
import { useTranslations } from "next-intl";
import HakkenEmptyState from "@/src/ui/components/feedback/HakkenEmptyState";
import { LoadingBlock } from "@/src/ui/components/screens/LoadingBlock";
import { Notice } from "@/src/ui/components/screens/Notice";
import { formatDayInWords, formatNumber } from "../../../sites/_components/siteFormat";
import type { CentralityRead } from "./centralityPages";

/** What stands in for the map while there's none: loading, a failed read, no site audit yet, or the pages still to be read. */
export function CentralityMissing({ read, host }: { read: CentralityRead | "FAILED" | undefined; host: string }) {
  const t = useTranslations("insights.centrality.missing");
  if (read === undefined) return <LoadingBlock className="h-[440px]" />;
  if (read === "FAILED") return <Notice>{t("failedRead")}</Notice>;
  const why = read.state === "OFF" ? t("off")
    : read.state === "READING" ? t("reading", { host })
      : read.audit === null ? t("noAudit", { host })
        : read.audit.pages <= 1 ? t("notOpened", { host, day: formatDayInWords(read.audit.day) })
          : read.state === "FAILED" ? t("notRead", { host }) : t("nextAudit", { host });
  return <HakkenEmptyState icon={Network} title={t("title")} description={why} />;
}

/** What the figures leave out: pages that couldn't be read, pages past the most Hakken reads, or a website with no sitemap. */
export function CentralityGaps({ read }: { read: CentralityRead }) {
  const t = useTranslations("sites.centrality");
  const tm = useTranslations("insights.centrality.missing");
  const { shown } = read;
  if (!shown) return null;
  const says = [
    ...(shown.leftOut > 0 ? [t("leftOut", { total: formatNumber(shown.pages + shown.leftOut), pages: formatNumber(shown.pages) })] : []),
    ...(shown.read < shown.pages ? [t("partRead", { read: formatNumber(shown.read), pages: formatNumber(shown.pages) })] : []),
    ...(shown.fromSitemap ? [] : [tm("noSitemap")]),
  ];
  return says.length > 0 ? <Notice>{says.join(" ")}</Notice> : null;
}
