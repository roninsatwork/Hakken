"use client";

import { useTranslations } from "next-intl";
import type { TeachingState } from "@/convex/knowledgeTeaching";
import { Checkbox } from "@/src/ui/components/screens/Checkbox";
import { FieldHint } from "@/src/ui/components/screens/SettingsCard";
import { StatusLabel } from "@/src/ui/components/screens/StatusLabel";
import type { StatusTone } from "@/src/ui/components/screens/statusTone";

/** An article's own page in Admin → Content → Knowledge: ours, or one kept from the web. */
export function teachingArticleHref(row: { kind: "OURS" | "WEB"; articleId: string }): string {
  return row.kind === "OURS" ? `/admin/content/knowledge/${row.articleId}` : `/admin/content/knowledge/web/${row.articleId}`;
}

const TONES: Record<TeachingState, StatusTone> = {
  NOT_PUBLISHED: "neutral",
  READING: "info",
  LEARNT: "success",
  FAILED: "warning",
};

/** Where a ticked article stands with the agents, in a word or two. */
export function TeachingStateLabel({ state }: { state: TeachingState }) {
  const t = useTranslations("admin.teachesAgents.state");
  return (
    <StatusLabel tone={TONES[state]} {...(state === "READING" ? { icon: "working" as const } : {})}>
      {t(state)}
    </StatusLabel>
  );
}

/**
 * Teaches the agents, on a Knowledge article's own page
 * (topical-authority-cheap-plan-2026-12-08.md): a tick, not a button, so it
 * shows at a glance whether an article is in or out. Saved with the article.
 * Ticked and published, the article is filed on the global wiki's shelf and
 * the wiki learns from it once it's read: the tick is the approval
 * (`convex/knowledgeTeaching.ts`). Once saved, the page says where it stands.
 */
export function TeachesAgentsTick({ checked, onChange, state }: { checked: boolean; onChange: (next: boolean) => void; state: TeachingState | null }) {
  const t = useTranslations("admin.teachesAgents");
  // The saved state belongs to the saved tick: while it is changed and not yet saved, it says nothing.
  const shown = checked && state !== null ? state : null;
  return (
    <div data-part="teaches-agents" className="flex flex-col gap-1.5 border-t border-border-dim pt-5">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
        <Checkbox label={t("label")} checked={checked} onChange={onChange} />
        {shown ? <TeachingStateLabel state={shown} /> : null}
      </div>
      <FieldHint>{shown === "NOT_PUBLISHED" || shown === "FAILED" ? t(`why.${shown}`) : t("hint")}</FieldHint>
    </div>
  );
}
