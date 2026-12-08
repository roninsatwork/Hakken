"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useMutation, useQuery } from "convex/react";
import { useTranslations } from "next-intl";
import { ArrowLeftRight } from "lucide-react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { useAdminAction } from "@/src/hooks/useAdminAction";
import { Select } from "@/src/ui/components/screens/Select";
import { FieldHint, FieldLabel } from "@/src/ui/components/screens/SettingsCard";
import { TrackingForm } from "../../../../_components/TrackingForm";
import { useTrackingPaths } from "../../../../_components/trackingPaths";
import { useSite, useSiteId } from "../../../_components/useSite";
import { sharedSiteQuery } from "../../../_components/useSiteParam";

/**
 * Tracked websites → a tracked website's move button (docs/plans/active/clients-mix-build-plan-2026-12-05.md; drawn as
 * `docs/plans/assets/clients-add-websites/look/mixRivalMove-1440.png`): compare it with another of the company's own
 * websites instead (`siteTracking.moveMyTracked`). It takes that website's searches, questions, collection day and place,
 * and keeps its own collection switch. The tracked website is named in the address (`?website=`), from the list it opens
 * from; one no longer tracked here says so in place of the form.
 */
export default function MoveTrackedWebsitePage() {
  const t = useTranslations("sites.sideBySide.moveForm");
  const tb = useTranslations("sites.sideBySide.trackForm");
  const siteId = useSiteId();
  const site = useSite();
  const router = useRouter();
  const params = useSearchParams();
  const query = sharedSiteQuery(params);
  const rival = site?.rivals.find((entry) => entry.siteId === params.get("website")) ?? null;
  const room = useQuery(api.siteTracking.trackedWebsiteRoom, rival ? { siteId: rival.siteId } : "skip");
  const move = useMutation(api.siteTracking.moveMyTracked);
  const action = useAdminAction({ scope: "sites-move-tracked" });
  const others = (room?.owned ?? []).filter((entry) => entry.siteId !== room?.own?.siteId);
  const [picked, setPicked] = useState("");
  const to = others.find((entry) => entry.siteId === picked) ?? others[0] ?? null;
  const back = `${useTrackingPaths(siteId).websites}${query}`;
  const host = rival?.host ?? "";

  const save = async () => {
    if (!rival || !to) return;
    const outcome = await action.run(() => move({ siteId: rival.siteId, toSiteId: to.siteId as Id<"companyWebsites"> }), { fallbackMessage: t("failed"), suppressErrorToast: true });
    if (outcome.ok) router.push(back);
  };

  return (
    <TrackingForm
      back={{ label: tb("back"), href: back }}
      icon={<ArrowLeftRight className="h-6 w-6 text-brand" />}
      title={t("title", { host: host || "…" })}
      description={t("description")}
      card={t("card")}
      save={t("save")}
      savingLabel={t("saving")}
      isSaving={action.isBusy()}
      canSave={Boolean(rival && to)}
      error={action.error}
      readOnly={tb("readOnly")}
      gone={site && !rival ? t("gone", { host: site.host }) : room && others.length === 0 ? t("noOther") : null}
      onSave={save}
    >
      <div className="flex flex-col gap-2">
        <FieldLabel htmlFor="move-tracked-website">{t("label")}</FieldLabel>
        <Select id="move-tracked-website" value={to?.siteId ?? ""} onChange={setPicked} className="max-w-md">
          {others.map((entry) => <option key={entry.siteId} value={entry.siteId}>{entry.host}</option>)}
        </Select>
        <FieldHint>{t("hint", { host: host || "…" })}</FieldHint>
      </div>
    </TrackingForm>
  );
}
