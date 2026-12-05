"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useMutation, useQuery } from "convex/react";
import { useTranslations } from "next-intl";
import { Telescope } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { generativeFanOutPath } from "@/convex/utils/generativeSearchPaths";
import { useAdminAction } from "@/src/hooks/useAdminAction";
import { Field } from "@/src/ui/components/screens/Field";
import { Select } from "@/src/ui/components/screens/Select";
import { FieldHint, FieldLabel } from "@/src/ui/components/screens/SettingsCard";
import { useSiteId } from "../../../../sites/_components/useSite";
import { sharedSiteQuery } from "../../../../sites/_components/useSiteParam";
import { GenerativeForm } from "../../../_components/GenerativeForm";

/**
 * Fan-out queries → Add a search (clients-make-their-own-changes-plan-2026-12-05.md; drawn as
 * `docs/plans/assets/clients-add-their-own/FanOutAdd.dc.html`). The company's own search, under one of the questions it
 * tracks, and tracked straight away while the website has room (`siteFanOutChanges.addSiteFanOutQuery`). The newest
 * question is chosen to start, as the board has it.
 */
export default function AddFanOutSearchPage() {
  const t = useTranslations("generativeSearch.fanOut");
  const siteId = useSiteId();
  const router = useRouter();
  const query = sharedSiteQuery(useSearchParams());
  const questions = useQuery(api.generativeAsk.trackedQuestions, { siteId });
  const answer = useQuery(api.siteAngles.listAngles, { siteId });
  const add = useMutation(api.siteFanOutChanges.addSiteFanOutQuery);
  const action = useAdminAction({ scope: "site-fan-out-add" });
  const [text, setText] = useState("");
  const [picked, setPicked] = useState<string | null>(null);
  const prompts = [...(questions?.rows ?? [])].sort((left, right) => right.addedAt - left.addedAt).map((row) => row.prompt);
  const question = picked ?? prompts[0] ?? "";
  const back = `${generativeFanOutPath(siteId)}${query}`;
  const tracking = answer?.tracking ?? null;

  const save = async () => {
    const outcome = await action.run(() => add({ siteId, prompt: question, queryText: text.trim() }), { fallbackMessage: t("form.addFailed"), suppressErrorToast: true });
    if (outcome.ok) router.push(back);
  };

  return (
    <GenerativeForm
      back={{ label: t("form.back"), href: back }}
      icon={<Telescope className="h-6 w-6 text-brand" />}
      title={t("form.addTitle")}
      description={t("form.addDescription")}
      card={t("form.card")}
      notice={tracking ? t("table.tracking", { count: tracking.count, limit: tracking.limit }) : null}
      save={t("form.addSave")}
      savingLabel={t("form.saving")}
      isSaving={action.isBusy()}
      canSave={Boolean(text.trim() && question)}
      error={action.error}
      readOnly={t("form.readOnly")}
      gone={questions && prompts.length === 0 ? t("form.noQuestions") : null}
      onSave={save}
    >
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Field label={t("form.search")} placeholder={t("form.placeholder")} value={text} required onChange={(event) => setText(event.target.value)} />
        <div className="flex flex-col gap-1.5">
          <FieldLabel htmlFor="fan-out-question">{t("form.question")}</FieldLabel>
          <Select id="fan-out-question" value={question} onChange={setPicked} className="w-full" selectClassName="h-[46px] rounded-[12px] text-[14px]">
            {prompts.map((prompt) => <option key={prompt} value={prompt}>{prompt}</option>)}
          </Select>
          <FieldHint>{t("form.questionHint")}</FieldHint>
        </div>
      </div>
    </GenerativeForm>
  );
}
