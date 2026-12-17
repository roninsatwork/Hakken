import { useTranslations } from "next-intl";

import { Checkbox } from "@/src/ui/components/screens/Checkbox";
import { WidgetPanel } from "./WidgetPanel";

type WidgetWelcomeSectionProps = {
  requireEmail: boolean;
  requireName: boolean;
  setRequireEmail: (value: boolean) => void;
  setRequireName: (value: boolean) => void;
};

export function WidgetWelcomeSection({
  requireEmail,
  requireName,
  setRequireEmail,
  setRequireName,
}: WidgetWelcomeSectionProps) {
  const t = useTranslations("ai.widget.welcome");
  return (
    <WidgetPanel
      title={t("title")}
      description={t("description")}
    >
      <div className="flex flex-col gap-4">
        <h3 className="text-[13px] font-semibold text-secondary">{t("chooseFields")}</h3>
        <Checkbox label={t("nameInput")} checked={requireName} onChange={setRequireName} />
        <Checkbox label={t("emailInput")} checked={requireEmail} onChange={setRequireEmail} />
      </div>
    </WidgetPanel>
  );
}
