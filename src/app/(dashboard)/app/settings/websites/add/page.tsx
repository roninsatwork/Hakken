"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useMutation } from "convex/react";
import { useTranslations } from "next-intl";
import { Globe } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { readWebsiteHost } from "@/convex/utils/websiteIdentity";
import { useAdminAction } from "@/src/hooks/useAdminAction";
import { Field } from "@/src/ui/components/screens/Field";
import { TrackingForm } from "../../../_components/TrackingForm";

const BACK = "/app/settings/websites";

/**
 * Settings → Your websites → Add a website (docs/plans/active/clients-mix-build-plan-2026-12-05.md; drawn as
 * `docs/plans/assets/clients-add-websites/look/add-1440.png`; Anthony, 5 December 2026: "how can I add more than one
 * website, this was the brief too"). One of the company's own websites added (`websiteSettings.addMyWebsite`), then set
 * up by itself: its names, what the business does, keywords and AI searches filled in from its pages and the web, and no
 * other website touched ("adding a website only fills that website"). The hint says the one host the address is saved
 * as, worked out as the server works it out (`readWebsiteHost`). A refusal (credits, today's limit, a website the company
 * has) is said in the form, and nothing is added.
 */
export default function AddYourWebsitePage() {
  const t = useTranslations("yourWebsites.add");
  const router = useRouter();
  const add = useMutation(api.websiteSettings.addMyWebsite);
  const action = useAdminAction({ scope: "settings-add-website" });
  const [address, setAddress] = useState("");
  const reading = readWebsiteHost(address);

  const save = async () => {
    const outcome = await action.run(() => add({ url: address.trim() }), { fallbackMessage: t("failed"), suppressErrorToast: true });
    if (outcome.ok) router.push(BACK);
  };

  return (
    <TrackingForm
      back={{ label: t("back"), href: BACK }}
      icon={<Globe className="h-6 w-6 text-brand" />}
      title={t("title")}
      description={t("description")}
      card={t("card")}
      notice={t("notice")}
      save={t("save")}
      savingLabel={t("saving")}
      isSaving={action.isBusy()}
      canSave={reading.ok}
      error={action.error}
      readOnly={t("readOnly")}
      onSave={save}
    >
      <Field
        label={t("label")}
        placeholder={t("placeholder")}
        hint={reading.ok ? t("savedAs", { host: reading.displayHost }) : t("hint")}
        value={address}
        required
        onChange={(event) => setAddress(event.target.value)}
      />
    </TrackingForm>
  );
}
