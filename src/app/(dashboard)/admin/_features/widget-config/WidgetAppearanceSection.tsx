import Image from "next/image";
import { AppWindow, Bell, Loader2, UploadCloud, Volume2, X } from "lucide-react";
import { useTranslations } from "next-intl";
import type { LogoUploadHandler } from "./types";
import { WidgetPanel } from "./WidgetPanel";
import { Field } from "@/src/ui/components/screens/Field";
import { Button } from "@/src/ui/components/screens/Button";
import { Checkbox } from "@/src/ui/components/screens/Checkbox";
import { FieldLabel, SettingRow } from "@/src/ui/components/screens/SettingsCard";

type WidgetAppearanceSectionProps = {
  activeColor: string;
  enableSounds: boolean;
  isUploadingLogo: boolean;
  logoPreviewUrl: string | null;
  name: string;
  onLogoUpload: LogoUploadHandler;
  setEnableSounds: (value: boolean) => void;
  setName: (value: string) => void;
  setShowPopupPreview: (value: boolean) => void;
  setThemeLogoUrl: (value: string) => void;
  setThemePlaceholder: (value: string) => void;
  setThemePrimaryColor: (value: string) => void;
  showPopupPreview: boolean;
  themeLogoUrl: string;
  themePlaceholder: string;
  themePrimaryColor: string;
};

export function WidgetAppearanceSection({
  activeColor,
  enableSounds,
  isUploadingLogo,
  logoPreviewUrl,
  name,
  onLogoUpload,
  setEnableSounds,
  setName,
  setShowPopupPreview,
  setThemeLogoUrl,
  setThemePlaceholder,
  setThemePrimaryColor,
  showPopupPreview,
  themeLogoUrl,
  themePlaceholder,
  themePrimaryColor,
}: WidgetAppearanceSectionProps) {
  const t = useTranslations("ai.widget.appearance");
  return (
    <WidgetPanel
      title={t("title")}
      description={t("description")}
    >
      <div className="grid grid-cols-1 gap-6">
        <Field
          label={t("nameLabel")}
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder={t("namePlaceholder")}
        />

        <div className="flex items-end gap-2">
          <div className="flex-1">
            <Field
              label={t("colourLabel")}
              value={themePrimaryColor}
              onChange={(event) => setThemePrimaryColor(event.target.value)}
              className="font-mono tracking-wider"
            />
          </div>
          {/* Stays the browser's colour picker, which the kit can't draw: square, in a control's line, no fill. */}
          <input
            type="color"
            aria-label={t("colourPickerLabel")}
            value={activeColor}
            onChange={(event) => setThemePrimaryColor(event.target.value)}
            className="h-[38px] w-14 shrink-0 cursor-pointer border border-line-control bg-transparent"
          />
        </div>

        <div className="flex flex-col gap-2">
          <FieldLabel>{t("logoLabel")}</FieldLabel>
          {themeLogoUrl ? (
            <div className="flex items-center gap-4 border border-line p-3">
              <div className="w-12 h-12 overflow-hidden border border-line flex-shrink-0">
                {logoPreviewUrl ? (
                  <Image
                    src={logoPreviewUrl}
                    alt={t("logoAlt")}
                    width={48}
                    height={48}
                    unoptimized
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <AppWindow className="w-full h-full p-3 text-secondary" />
                )}
              </div>
              <div className="flex-1 min-w-0 flex flex-col justify-center">
                <span className="text-[13px] text-foreground font-medium truncate">
                  {themeLogoUrl.startsWith("blob:") ? t("uploading") : t("customLogoSet")}
                </span>
              </div>
              <Button
                variant="icon"
                onClick={() => setThemeLogoUrl("")}
                disabled={isUploadingLogo}
                aria-label={t("removeLogo")}
                className="flex h-7 w-7 shrink-0 items-center justify-center border border-transparent p-0 hover:border-line-control hover:bg-transparent hover:text-destructive"
              >
                <X className="h-3.5 w-3.5" />
              </Button>
            </div>
          ) : (
            // The browser's file picker stays, laid invisibly over the area: square, in a dashed line, no fill.
            <div className="relative group border border-dashed border-line-control hover:bg-foreground/[0.02] transition-colors p-4 flex flex-col items-center justify-center text-center cursor-pointer overflow-hidden">
              <input
                type="file"
                accept="image/*"
                onChange={onLogoUpload}
                disabled={isUploadingLogo}
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer disabled:cursor-not-allowed"
              />
              {isUploadingLogo ? (
                <Loader2 className="w-6 h-6 text-brand animate-spin mb-2" />
              ) : (
                <UploadCloud className="w-6 h-6 text-secondary mb-2" />
              )}
              <span className="text-[13px] font-medium text-foreground">
                {isUploadingLogo ? t("uploading") : t("clickToUpload")}
              </span>
              <span className="text-[11px] text-secondary mt-1">
                {t("logoHint")}
              </span>
            </div>
          )}
        </div>

        <Field
          label={t("placeholderLabel")}
          value={themePlaceholder}
          onChange={(event) => setThemePlaceholder(event.target.value)}
          placeholder={t("placeholderPlaceholder")}
        />

        <div className="mt-2 flex flex-col">
          <SettingRow label={<span className="flex items-center gap-3"><Volume2 className="h-4 w-4 text-brand" aria-hidden="true" />{t("sounds")}</span>}>
            <div className="flex justify-end">
              <Checkbox label={t("sounds")} labelHidden checked={enableSounds} onChange={setEnableSounds} />
            </div>
          </SettingRow>
          <SettingRow label={<span className="flex items-center gap-3"><Bell className="h-4 w-4 text-brand" aria-hidden="true" />{t("popupPreview")}</span>}>
            <div className="flex justify-end">
              <Checkbox label={t("popupPreview")} labelHidden checked={showPopupPreview} onChange={setShowPopupPreview} />
            </div>
          </SettingRow>
        </div>
      </div>
    </WidgetPanel>
  );
}
