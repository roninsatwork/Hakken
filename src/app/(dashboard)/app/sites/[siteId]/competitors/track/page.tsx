"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useMutation, useQuery } from "convex/react";
import { useTranslations } from "next-intl";
import { ArrowLeftRight } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { readWebsiteHost } from "@/convex/utils/websiteIdentity";
import { useAdminAction } from "@/src/hooks/useAdminAction";
import { Field } from "@/src/ui/components/screens/Field";
import { TrackingForm } from "../../../../_components/TrackingForm";
import { useTrackingPaths } from "../../../../_components/trackingPaths";
import { useSiteId } from "../../../_components/useSite";
import { sharedSiteQuery } from "../../../_components/useSiteParam";

/**
 * Tracked websites → Track a website (docs/plans/active/clients-mix-build-plan-2026-12-05.md; drawn as
 * `docs/plans/assets/clients-add-websites/look/mixRivalAdd-1440.png`). An address typed or pasted in, tracked beside this
 * website (`siteTracking.trackMyWebsite`) as Admin tracks one: it's collected on this website's day and from its place, so
 * first at its next collection. The hint says the one host the address is saved as, worked out as the server works it out
 * (`readWebsiteHost`), and the note how many are tracked of the most the website can.
 */
export default function TrackWebsitePage() {
  const t = useTranslations("sites.sideBySide.trackForm");
  const siteId = useSiteId();
  const router = useRouter();
  const query = sharedSiteQuery(useSearchParams());
  const room = useQuery(api.siteTracking.trackedWebsiteRoom, { siteId });
  const track = useMutation(api.siteTracking.trackMyWebsite);
  const action = useAdminAction({ scope: "sites-track-website" });
  const [address, setAddress] = useState("");
  const back = `${useTrackingPaths(siteId).websites}${query}`;
  const host = room?.own?.host ?? "";
  const full = room !== undefined && room.tracked >= room.limit;
  const reading = readWebsiteHost(address);
  // Tracking is from one of your own websites: on a tracked website's page there's nothing here to add to.
  const notOwn = room !== undefined && room.own?.siteId !== siteId;

  const save = async () => {
    const outcome = await action.run(() => track({ siteId, address: address.trim() }), { fallbackMessage: t("failed"), suppressErrorToast: true });
    if (outcome.ok) router.push(back);
  };

  return (
    <TrackingForm
      back={{ label: t("back"), href: back }}
      icon={<ArrowLeftRight className="h-6 w-6 text-brand" />}
      title={t("title")}
      description={t("description", { host })}
      card={t("card")}
      notice={room ? (full ? t("full", { limit: room.limit, host }) : t("notice", { count: room.tracked, limit: room.limit, host })) : null}
      save={t("save")}
      savingLabel={t("saving")}
      isSaving={action.isBusy()}
      canSave={reading.ok && room !== undefined && !full}
      error={action.error}
      readOnly={t("readOnly")}
      gone={notOwn ? t("notOwn") : null}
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
