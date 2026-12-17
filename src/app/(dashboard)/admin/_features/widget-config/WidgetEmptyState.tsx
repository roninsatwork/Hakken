import { AppWindow, Loader2, Plus } from "lucide-react";
import { useTranslations } from "next-intl";

import { Button } from "@/src/ui/components/screens/Button";

type WidgetEmptyStateProps = {
  actionLabel?: string;
  description?: string;
  isSaving: boolean;
  onInitialize: () => void;
  title?: string;
};

export function WidgetEmptyState({
  actionLabel,
  description,
  isSaving,
  onInitialize,
  title,
}: WidgetEmptyStateProps) {
  const t = useTranslations("ai.widget.emptyState");
  actionLabel ??= t("action");
  description ??= t("description");
  title ??= t("title");
  return (
    // HakkenEmptyState's look, with no box of its own: a grey icon, a short title, one line, then its button.
    <div className="flex flex-col items-center justify-center py-24 px-6 text-center">
      <AppWindow className="mb-3 h-[22px] w-[22px] text-muted" strokeWidth={1.75} aria-hidden="true" />
      <h3 className="text-sm font-medium text-foreground mb-1">{title}</h3>
      <p className="text-[13px] text-secondary max-w-sm mb-6">
        {description}
      </p>
      <Button
        variant="brand"
        onClick={onInitialize}
        disabled={isSaving}
      >
        {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
        <span>{actionLabel}</span>
      </Button>
    </div>
  );
}
