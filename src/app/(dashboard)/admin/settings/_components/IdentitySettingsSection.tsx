import Image from "next/image";
import type { ChangeEvent } from "react";
import { Building2, ImageIcon, Loader2, X } from "lucide-react";
import { SettingBlock } from "./SettingBlock";
import { Field } from "@/src/ui/components/screens/Field";
import { SectionLabel } from "@/src/ui/components/screens/SectionLabel";
import type { SystemSettingsFormData } from "./types";

type IdentitySettingsSectionProps = {
  formData: SystemSettingsFormData;
  setFormData: (formData: SystemSettingsFormData) => void;
  uploadingLight: boolean;
  uploadingDark: boolean;
  onFileUpload: (event: ChangeEvent<HTMLInputElement>, mode: "light" | "dark") => void;
  onRemoveLogo: (mode: "light" | "dark") => void;
  t: (key: string) => string;
};

export function IdentitySettingsSection({
  formData,
  setFormData,
  uploadingLight,
  uploadingDark,
  onFileUpload,
  onRemoveLogo,
  t,
}: IdentitySettingsSectionProps) {
  return (
    <section className="flex flex-col gap-6">
      <SectionLabel as="h3" className="flex items-center gap-2">
        <Building2 className="w-3.5 h-3.5" aria-hidden="true" /> {t("identity.title")}
      </SectionLabel>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        <SettingBlock title={t("identity.platformName")} sub={t("identity.platformNameSub")}>
          {/* The card's own title names this box, so the label is kept for
              anyone listening rather than printed twice. */}
          <Field
            label={t("identity.platformName")}
            labelHidden
            value={formData.platformName || ""}
            onChange={(event) => setFormData({ ...formData, platformName: event.target.value })}
            placeholder={t("identity.placeholder")}
          />
        </SettingBlock>

        <SettingBlock title={t("identity.logoLight")} sub={t("identity.logoLightSub")}>
          {/* White behind the light logo and black behind the dark one: the tile shows the logo on the ground it's for. */}
          <div className="w-full h-[120px] border border-dashed border-line-control flex items-center justify-center relative overflow-hidden bg-white group">
            {formData.logoUrlLight ? (
              <Image
                src={formData.logoUrlLight}
                width={180}
                height={80}
                unoptimized
                className="max-w-[80%] max-h-[80%] object-contain mix-blend-multiply"
                alt={t("identity.logoLight")}
              />
            ) : (
              <ImageIcon className="w-8 h-8 text-muted" />
            )}
            <input type="file" aria-label={t("identity.logoLight")} onChange={(event) => onFileUpload(event, "light")} className="absolute inset-0 opacity-0 cursor-pointer w-full h-full z-10" />
            {/* Sits above the file input, which covers the whole tile: without a
                higher layer the click to remove would open the file picker. */}
            {formData.logoUrlLight ? (
              // Stays raw: a small square button pinned over the logo tile, above its file input.
              <button
                type="button"
                onClick={() => onRemoveLogo("light")}
                aria-label={t("identity.removeLogoLight")}
                title={t("identity.removeLogoLight")}
                className="absolute top-2 right-2 z-20 flex items-center gap-1.5 border border-line-control bg-background px-2.5 py-1.5 text-[12px] font-medium text-foreground transition-colors hover:text-destructive"
              >
                <X className="w-3.5 h-3.5" />
                {t("identity.removeLogo")}
              </button>
            ) : null}
            {uploadingLight && <div className="absolute inset-0 bg-background/80 flex items-center justify-center z-30"><Loader2 className="w-6 h-6 animate-spin text-brand" /></div>}
          </div>
        </SettingBlock>

        <SettingBlock title={t("identity.logoDark")} sub={t("identity.logoDarkSub")}>
          <div className="w-full h-[120px] border border-dashed border-line-control flex items-center justify-center relative overflow-hidden bg-black group">
            {formData.logoUrlDark ? (
              <Image
                src={formData.logoUrlDark}
                width={180}
                height={80}
                unoptimized
                className="max-w-[80%] max-h-[80%] object-contain"
                alt={t("identity.logoDark")}
              />
            ) : (
              <ImageIcon className="w-8 h-8 text-muted" />
            )}
            <input type="file" aria-label={t("identity.logoDark")} onChange={(event) => onFileUpload(event, "dark")} className="absolute inset-0 opacity-0 cursor-pointer w-full h-full z-10" />
            {formData.logoUrlDark ? (
              // Stays raw: a small square button pinned over the logo tile, above its file input.
              <button
                type="button"
                onClick={() => onRemoveLogo("dark")}
                aria-label={t("identity.removeLogoDark")}
                title={t("identity.removeLogoDark")}
                className="absolute top-2 right-2 z-20 flex items-center gap-1.5 border border-line-control bg-background px-2.5 py-1.5 text-[12px] font-medium text-foreground transition-colors hover:text-destructive"
              >
                <X className="w-3.5 h-3.5" />
                {t("identity.removeLogo")}
              </button>
            ) : null}
            {uploadingDark && <div className="absolute inset-0 bg-background/80 flex items-center justify-center z-30"><Loader2 className="w-6 h-6 animate-spin text-brand" /></div>}
          </div>
        </SettingBlock>
      </div>

      <SettingBlock title={t("identity.emailSender")} sub={t("identity.emailSenderSub")}>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Field
            label={t("identity.emailSenderName")}
            value={formData.emailSenderName || ""}
            onChange={(event) => setFormData({ ...formData, emailSenderName: event.target.value })}
            placeholder={t("identity.emailSenderNamePlaceholder")}
          />
          <Field
            label={t("identity.emailSenderAddress")}
            type="email"
            value={formData.emailSenderAddress || ""}
            onChange={(event) => setFormData({ ...formData, emailSenderAddress: event.target.value })}
            placeholder={t("identity.emailSenderAddressPlaceholder")}
          />
        </div>
      </SettingBlock>
    </section>
  );
}
