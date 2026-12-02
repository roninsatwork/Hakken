"use client";

import { useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Doc, Id } from "@/convex/_generated/dataModel";
import { useState } from "react";
import { Save, Loader2 } from "lucide-react";
import { WriteButton } from "@/src/ui/components/screens/AccessLevel";
import { Field, TextAreaField } from "@/src/ui/components/screens/Field";
import { useAutoSetupWords } from "../_components/useAutoSetupWords";
import { useAdminAction } from "@/src/hooks/useAdminAction";
import { CompanyBillingCard } from "@/src/ui/components/billing/CompanyBillingCard";
import { useTranslations } from "next-intl";

type CompanyOverviewContentProps = {
  companyId: Id<"companies">;
  company: Doc<"companies">;
  user: Pick<Doc<"users">, "role" | "impersonatingCompanyId"> | null | undefined;
};

export default function CompanyOverviewContent({
  companyId,
  company,
  user,
}: CompanyOverviewContentProps) {
  const t = useTranslations("admin.companyDetails.profile");
  const autoSetup = useAutoSetupWords();
  const updateProfile = useMutation(api.companies.updateCompanyProfile);
  const action = useAdminAction({ scope: "admin-company-profile" });
  const isSuperAdmin = user?.role === "SUPER_ADMIN";

  const [nameVal, setNameVal] = useState("");
  const [descVal, setDescVal] = useState("");
  const [overviewVal, setOverviewVal] = useState("");

  const [saveMessage, setSaveMessage] = useState({ text: "", type: "" });
  const isSaving = action.isBusy();

  // Adopted during render rather than in an effect, as the settings form does:
  // an effect paints the empty form for a frame before replacing it. The
  // sentinel is the company's id, not the document. A reference sentinel looks
  // equivalent and is not: it re-seeds on every server change, which overwrites
  // whatever the person is typing, and it never settles at all against a caller
  // that hands back a fresh object each read — which is how the same pattern on
  // the model pricing screen rendered until React gave up.
  const [seenCompanyId, setSeenCompanyId] = useState<Id<"companies"> | null>(null);
  if (company && company._id !== seenCompanyId) {
    setSeenCompanyId(company._id);
    setNameVal(company.name || "");
    setDescVal(company.description || "");
    setOverviewVal(company.overview || "");
  }

  const handleSave = async () => {
    setSaveMessage({ text: "", type: "" });
    const outcome = await action.run(
      async () => {
        await updateProfile({
          id: companyId,
          name: nameVal,
          description: descVal,
          overview: overviewVal,
        });
      },
      { suppressErrorToast: true, fallbackMessage: t("saveFailed") }
    );
    if (outcome.ok) {
      setSaveMessage({ text: t("saveSuccess"), type: "success" });
      setTimeout(() => setSaveMessage({ text: "", type: "" }), 3000);
    } else {
      setSaveMessage({ text: outcome.message, type: "error" });
    }
  };

  const isPristine = (company.name || "") === nameVal
    && (company.description || "") === descVal
    && (company.overview || "") === overviewVal;

  return (
    <div className="flex flex-col gap-6 w-full">
      {isSuperAdmin && !user?.impersonatingCompanyId && <CompanyBillingCard companyId={companyId} />}
      <div className="bg-sidebar/40 border border-border-dim rounded-[24px] backdrop-blur-xl p-6 shadow-sm flex flex-col gap-6">
        <div className="flex flex-col gap-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <Field
              label={t("nameLabel")}
              value={nameVal}
              onChange={(event) => setNameVal(event.target.value)}
              placeholder={t("namePlaceholder")}
            />

            <Field
              label={t("descriptionLabel")}
              hint={company.hakkenWrote?.description && descVal === (company.description || "") ? autoSetup.wroteThis(company.hakkenWrote.description) ?? undefined : undefined}
              value={descVal}
              onChange={(event) => setDescVal(event.target.value)}
              placeholder={t("descriptionPlaceholder")}
            />
          </div>

          <TextAreaField
            label={t("aboutLabel")}
            hint={(company.hakkenWrote?.overview && overviewVal === (company.overview || "") ? autoSetup.wroteThis(company.hakkenWrote.overview) : null) ?? t("aboutHint")}
            value={overviewVal}
            onChange={(event) => setOverviewVal(event.target.value)}
            className="min-h-[220px] resize-y"
            placeholder={t("aboutPlaceholder")}
          />

        </div>

        <div className="flex items-center justify-between pt-4 border-t border-border-dim/50 mt-0">
          <div className="text-[13px] font-medium">
            {saveMessage.text && (
              <span className={saveMessage.type === "success" ? "text-brand" : "text-red-500"}>
                {saveMessage.text}
              </span>
            )}
          </div>
          <WriteButton
            onClick={handleSave}
            disabled={isSaving || isPristine || !nameVal.trim()}
            className="flex items-center gap-2 px-6 py-2.5 rounded-[12px] bg-brand text-on-brand font-bold tracking-wide hover:bg-brand/90 transition-all text-[13px] disabled:opacity-50 disabled:cursor-not-allowed shadow-[0_4px_14px_rgba(var(--brand-rgb),0.2)]"
          >
            {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            {t("saveProfile")}
          </WriteButton>
        </div>
      </div>

    </div>
  );
}
