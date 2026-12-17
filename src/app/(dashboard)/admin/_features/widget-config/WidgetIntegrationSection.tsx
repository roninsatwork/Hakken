import { AppWindow, MonitorSpeaker } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button, buttonClasses } from "@/src/ui/components/screens/Button";
import { Switch } from "@/src/ui/components/screens/SettingsCard";
import { useSystemSettings } from "@/src/context/SystemSettingsContext";
import { formatDateTime } from "@/src/lib/dates";
import { WidgetPanel } from "./WidgetPanel";
import { Field } from "@/src/ui/components/screens/Field";

type WidgetIntegrationSectionProps = {
  allowedDomains: string;
  codeSnippet: string;
  copied: boolean;
  onCopy: () => void;
  setAllowedDomains: (value: string) => void;
  widgetId: string;
  kioskEnabled: boolean;
  setKioskEnabled: (value: boolean) => void;
  kioskLastSeenAt?: number;
  kioskSessionCount?: number;
};

export function WidgetIntegrationSection({
  allowedDomains,
  codeSnippet,
  copied,
  onCopy,
  setAllowedDomains,
  widgetId,
  kioskEnabled,
  setKioskEnabled,
  kioskLastSeenAt,
  kioskSessionCount,
}: WidgetIntegrationSectionProps) {
  const { platformName } = useSystemSettings();
  const t = useTranslations("ai.widget.integration");
  return (
    <WidgetPanel
      title={t("title")}
      description={t("description")}
    >
      <div className="flex flex-col gap-3">
        <Field
          label={t("domainsLabel")}
          hint={t("domainsHint")}
          value={allowedDomains}
          onChange={(event) => setAllowedDomains(event.target.value)}
          placeholder={t("domainsPlaceholder")}
          className="font-mono"
        />
      </div>

      <div className="mt-4">
        <span className="mb-3 block mt-1 text-[11px] font-medium uppercase tracking-[0.08em] text-secondary">
          {t("snippetLabel")}
        </span>
        {/* CodeBlock's look, with the page's own Copy, which says when the browser blocked it. */}
        <div className="border border-line overflow-hidden flex flex-col relative group">
          <pre className="p-3.5 text-[12px] text-foreground overflow-x-auto font-mono leading-relaxed select-all">
            {codeSnippet}
          </pre>
          <div className="border-t border-line py-3 px-3.5">
            <Button
              variant="outline"
              onClick={onCopy}
              className="min-w-[160px]"
            >
              {copied ? t("copied") : t("copy")}
            </Button>
          </div>
        </div>
      </div>

      {/* The receptionist screen: the same widget, full screen, walk up and
          talk. Off by default — a widget must opt in to kiosk duty. */}
      <div className="mt-4 pt-6 border-t border-line">
        <div className="flex items-start justify-between gap-4">
          <div className="flex min-w-0 flex-col gap-1">
            <span className="text-[13px] font-semibold text-foreground">{t("kiosk.title")}</span>
            <p className="text-[13px] text-secondary leading-relaxed">
              {t("kiosk.description")} {kioskEnabled ? t("kiosk.onHint") : t("kiosk.offHint")}
            </p>
          </div>
          <Switch label={t("kiosk.title")} checked={kioskEnabled} onChange={setKioskEnabled} className="mt-0.5" />
        </div>
        {kioskEnabled && (
          <div className="mt-4 flex flex-col gap-2">
            <a
              href={`/kiosk/${widgetId}`}
              target="_blank"
              rel="noopener noreferrer"
              className={buttonClasses("outline", "w-full max-w-sm")}
            >
              <MonitorSpeaker className="w-4 h-4" />
              {t("kiosk.open")}
            </a>
            <p className="text-[12px] text-muted">
              {kioskLastSeenAt
                ? t("kiosk.lastSeen", { date: formatDateTime(kioskLastSeenAt), count: kioskSessionCount ?? 0 })
                : t("kiosk.notSeen")}
            </p>
          </div>
        )}
      </div>

      <div className="mt-4 pt-6 border-t border-line">
        <p className="text-[13px] text-secondary mb-4 leading-relaxed">
          {t("sandboxHint", { platformName })}
        </p>
        <a
          href={`/sandbox/${widgetId}`}
          target="_blank"
          rel="noopener noreferrer"
          className={buttonClasses("outline", "w-full max-w-sm")}
        >
          <AppWindow className="w-4 h-4" />
          {t("sandboxButton")}
        </a>
      </div>
    </WidgetPanel>
  );
}
