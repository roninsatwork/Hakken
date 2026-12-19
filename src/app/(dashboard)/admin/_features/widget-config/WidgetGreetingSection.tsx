import { useTranslations } from "next-intl";

import { TextAreaField } from "@/src/ui/components/screens/Field";
import { Switch } from "@/src/ui/components/screens/SettingsCard";
import { WidgetPanel } from "./WidgetPanel";

type WidgetGreetingSectionProps = {
  enableGreeting: boolean;
  setEnableGreeting: (value: boolean) => void;
  setThemeGreeting: (value: string) => void;
  themeGreeting: string;
};

export function WidgetGreetingSection({
  enableGreeting,
  setEnableGreeting,
  setThemeGreeting,
  themeGreeting,
}: WidgetGreetingSectionProps) {
  const t = useTranslations("ai.widget.greeting");
  return (
    <WidgetPanel
      title={t("title")}
      description={t("description")}
    >
      {/*
        A setting, not a list.
        This was a table with four column headings — Greeting name, Status,
        Enable/disable, Configure — above exactly one hardcoded row, because
        there is only ever one greeting. Headings that promise a list which never
        arrives are worse than no headings. It reads as every other setting in the
        app now: the name and its switch on one line, the message underneath.
      */}
      <div className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-4">
          <div className="flex flex-col gap-0.5">
            <span className="text-[14px] font-medium text-foreground">{t("defaultGreeting")}</span>
            <span className="text-[12px] text-secondary">
              {enableGreeting ? t("shownAutomatically") : t("turnedOff")}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-[12px] text-secondary">{enableGreeting ? t("on") : t("off")}</span>
            <Switch label={t("defaultGreeting")} checked={enableGreeting} onChange={setEnableGreeting} />
          </div>
        </div>

        <TextAreaField
          label={t("messageLabel")}
          rows={2}
          value={themeGreeting}
          onChange={(event) => setThemeGreeting(event.target.value)}
          disabled={!enableGreeting}
          placeholder={t("messagePlaceholder")}
          className="resize-none disabled:opacity-50"
        />
      </div>
    </WidgetPanel>
  );
}
