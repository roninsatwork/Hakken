import { Plus, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { canAddConversationStarter } from "./widgetConfigUtils";
import { WidgetPanel } from "./WidgetPanel";
import { Field } from "@/src/ui/components/screens/Field";
import { Button } from "@/src/ui/components/screens/Button";
import { CompactList } from "@/src/ui/components/screens/CompactList";
import { RowActions, RowIconButton } from "@/src/ui/components/screens/Table";

type WidgetConversationStartersSectionProps = {
  conversationStarters: string[];
  onAddStarter: () => void;
  onRemoveStarter: (index: number) => void;
  setStarterInput: (value: string) => void;
  starterInput: string;
};

export function WidgetConversationStartersSection({
  conversationStarters,
  onAddStarter,
  onRemoveStarter,
  setStarterInput,
  starterInput,
}: WidgetConversationStartersSectionProps) {
  const t = useTranslations("ai.widget.starters");
  const canAddStarter = canAddConversationStarter(starterInput, conversationStarters);

  return (
    <WidgetPanel
      title={t("title")}
      description={t("description")}
    >
      <div className="flex flex-col gap-4">
        <div className="flex items-center gap-2">
          {/* The panel's own heading already names this box, so the label is
              kept for anyone listening rather than repeated on screen. */}
          <div className="flex-1">
            <Field
              label={t("addLabel")}
              labelHidden
              value={starterInput}
              onChange={(event) => setStarterInput(event.target.value)}
              onKeyDown={(event) => event.key === "Enter" && onAddStarter()}
              disabled={conversationStarters.length >= 4}
              placeholder={t("inputPlaceholder")}
              className="disabled:opacity-50"
            />
          </div>
          <span className="w-12 text-right font-mono text-[12px] tabular-nums text-muted">
            {t("count", { count: conversationStarters.length })}
          </span>
        </div>
        <Button
          variant="outline"
          onClick={onAddStarter}
          disabled={!canAddStarter}
          className="self-start disabled:cursor-not-allowed"
        >
          <Plus className="w-4 h-4" aria-hidden="true" /> {t("addButton")}
        </Button>
      </div>

      {/* The kit's short list owns the rows, the lines between them and the empty line. */}
      <CompactList
        className="mt-4"
        rows={conversationStarters.map((starter, index) => ({ starter, index }))}
        rowKey={(row) => `${row.starter}-${row.index}`}
        density="tight"
        empty={t("empty")}
        columns={[
          { key: "starter", className: "text-[13px] text-foreground", cell: (row) => row.starter },
          {
            key: "remove",
            align: "right",
            cell: (row) => (
              <RowActions alwaysVisible>
                <RowIconButton label={t("remove")} tone="danger" onClick={() => onRemoveStarter(row.index)}>
                  <X />
                </RowIconButton>
              </RowActions>
            ),
          },
        ]}
      />
    </WidgetPanel>
  );
}
