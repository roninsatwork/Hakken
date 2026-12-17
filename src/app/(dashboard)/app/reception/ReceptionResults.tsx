"use client";

import type { FunctionReturnType } from "convex/server";
import { ExternalLink } from "lucide-react";
import { useTranslations } from "next-intl";
import { api } from "@/convex/_generated/api";
import { formatDateTime } from "@/src/lib/dates";
import HakkenEmptyState from "@/src/ui/components/feedback/HakkenEmptyState";
import { buttonClasses } from "@/src/ui/components/screens/Button";

type ReceptionScreens = FunctionReturnType<typeof api.kiosk.listMyReceptionScreens>;

export default function ReceptionResults({ screens }: { screens: ReceptionScreens }) {
  const t = useTranslations("reception");

  if (screens.length === 0) {
    return <HakkenEmptyState title={t("empty")} description={t("emptyHint")} />;
  }

  return screens.map((screen) => (
    <section
      key={screen.widgetId}
      className="border border-line px-8 py-10 text-center"
    >
      <p className="text-[12px] uppercase tracking-[0.2em] text-secondary">
        {t("screenLabel")}
      </p>
      <p className="mt-3 text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
        {screen.name}
      </p>
      <a
        href={`/kiosk/${screen.widgetId}`}
        target="_blank"
        rel="noopener noreferrer"
    className={buttonClasses("primary", "mt-6")}
      >
        <ExternalLink className="w-4 h-4" />
        {t("open")}
      </a>
      <p className="mt-5 text-[13px] text-secondary">
        {screen.lastSeenAt
          ? t("lastSeen", {
              when: formatDateTime(screen.lastSeenAt),
              count: screen.sessionCount,
            })
          : t("neverSeen")}
      </p>
    </section>
  ));
}
