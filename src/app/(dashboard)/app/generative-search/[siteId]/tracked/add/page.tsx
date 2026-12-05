"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useMutation, useQuery } from "convex/react";
import { useTranslations } from "next-intl";
import { ListChecks } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { generativeTrackedPath } from "@/convex/utils/generativeSearchPaths";
import { MAX_PROMPT_LENGTH } from "@/convex/utils/promptLimits";
import { useAdminAction } from "@/src/hooks/useAdminAction";
import { Field } from "@/src/ui/components/screens/Field";
import { useSiteId } from "../../../../sites/_components/useSite";
import { sharedSiteQuery } from "../../../../sites/_components/useSiteParam";
import { GenerativeForm } from "../../../_components/GenerativeForm";

/**
 * Tracked questions → Add a question (clients-make-their-own-changes-plan-2026-12-05.md; drawn as
 * `docs/plans/assets/clients-add-their-own/TrackedAdd.dc.html`). Typed in here, with no need to ask it first on Ask AI
 * assistants, and tracked as Ask's Track this question tracks one (`generativeAsk.trackQuestion`): asked of each
 * assistant the company can ask at its next monthly check. The note says what a question costs and how many are tracked
 * of the most the website can.
 */
export default function AddTrackedQuestionPage() {
  const t = useTranslations("generativeSearch.tracked");
  const siteId = useSiteId();
  const router = useRouter();
  const query = sharedSiteQuery(useSearchParams());
  const data = useQuery(api.generativeAsk.trackedQuestions, { siteId });
  const track = useMutation(api.generativeAsk.trackQuestion);
  const action = useAdminAction({ scope: "generative-search-track-question" });
  const [text, setText] = useState("");
  const back = `${generativeTrackedPath(siteId)}${query}`;

  const save = async () => {
    const outcome = await action.run(() => track({ siteId, question: text.trim() }), { fallbackMessage: t("form.addFailed"), suppressErrorToast: true });
    if (outcome.ok) router.push(back);
  };

  return (
    <GenerativeForm
      back={{ label: t("form.back"), href: back }}
      icon={<ListChecks className="h-6 w-6 text-brand" />}
      title={t("form.addTitle")}
      description={t("form.addDescription")}
      card={t("form.card")}
      notice={data ? t("form.addNotice", { each: data.perCheck, count: data.rows.length, limit: data.limit }) : null}
      save={t("form.addSave")}
      savingLabel={t("form.saving")}
      isSaving={action.isBusy()}
      canSave={Boolean(text.trim())}
      error={action.error}
      readOnly={t("form.readOnly")}
      onSave={save}
    >
      <Field
        label={t("form.question")}
        placeholder={t("form.placeholder")}
        hint={t("form.hint")}
        value={text}
        maxLength={MAX_PROMPT_LENGTH}
        required
        onChange={(event) => setText(event.target.value)}
      />
    </GenerativeForm>
  );
}
