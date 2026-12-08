"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useMutation, useQuery } from "convex/react";
import { useTranslations } from "next-intl";
import { Crosshair } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { useAdminAction } from "@/src/hooks/useAdminAction";
import { Field } from "@/src/ui/components/screens/Field";
import { TrackingForm } from "../../../../../_components/TrackingForm";
import { useTrackingPaths } from "../../../../../_components/trackingPaths";
import { useSiteId } from "../../../../_components/useSite";
import { sharedSiteQuery } from "../../../../_components/useSiteParam";

/** A search's words, as long as the server keeps (`MAX_KEYWORD_LENGTH` in convex/websiteCanonical.ts). */
const SEARCH_MAX = 120;

/**
 * Tracked searches → Add a search (docs/plans/active/clients-mix-build-plan-2026-12-05.md; drawn as
 * `docs/plans/assets/clients-add-websites/look/mixSearchAdd-1440.png`). Typed in here and added to the website's own list
 * (`siteTracking.addMySearch`), as Admin adds one: it's checked on Google at the website's next monthly collection. The note
 * says how many are tracked of the most the website can, and a full list says so in place of letting a save fail.
 */
export default function AddTrackedSearchPage() {
  const t = useTranslations("sites.trackedSearches.form");
  const siteId = useSiteId();
  const router = useRouter();
  const query = sharedSiteQuery(useSearchParams());
  const room = useQuery(api.siteTracking.trackedSearchRoom, { siteId });
  const add = useMutation(api.siteTracking.addMySearch);
  const action = useAdminAction({ scope: "sites-add-search" });
  const [text, setText] = useState("");
  const back = `${useTrackingPaths(siteId).searches}${query}`;
  const full = room !== undefined && room.tracked >= room.limit;

  const save = async () => {
    const outcome = await action.run(() => add({ siteId, search: text.trim() }), { fallbackMessage: t("failed"), suppressErrorToast: true });
    if (outcome.ok) router.push(back);
  };

  return (
    <TrackingForm
      back={{ label: t("back"), href: back }}
      icon={<Crosshair className="h-6 w-6 text-brand" />}
      title={t("title")}
      description={t("description")}
      card={t("card")}
      notice={room ? (full ? t("full", { limit: room.limit }) : t("notice", { count: room.tracked, limit: room.limit })) : null}
      save={t("save")}
      savingLabel={t("saving")}
      isSaving={action.isBusy()}
      canSave={Boolean(text.trim()) && room !== undefined && !full}
      error={action.error}
      readOnly={t("readOnly")}
      gone={room && !room.own ? t("notOwn") : null}
      onSave={save}
    >
      <Field
        label={t("label")}
        placeholder={t("placeholder")}
        hint={room ? t("hint", { place: room.place, the: room.placeThe ? "yes" : "no" }) : undefined}
        value={text}
        maxLength={SEARCH_MAX}
        required
        onChange={(event) => setText(event.target.value)}
      />
    </TrackingForm>
  );
}
