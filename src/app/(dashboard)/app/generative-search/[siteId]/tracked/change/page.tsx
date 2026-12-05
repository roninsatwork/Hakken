"use client";

import { useState, type ReactNode } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useMutation, useQuery } from "convex/react";
import { useTranslations } from "next-intl";
import { ListChecks } from "lucide-react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { generativeTrackedPath } from "@/convex/utils/generativeSearchPaths";
import { MAX_PROMPT_LENGTH } from "@/convex/utils/promptLimits";
import { useAdminAction } from "@/src/hooks/useAdminAction";
import { Field } from "@/src/ui/components/screens/Field";
import { useSiteId } from "../../../../sites/_components/useSite";
import { sharedSiteQuery } from "../../../../sites/_components/useSiteParam";
import { GenerativeForm } from "../../../_components/GenerativeForm";

/**
 * Tracked questions → Change the question (clients-make-their-own-changes-plan-2026-12-05.md; drawn as
 * `docs/plans/assets/clients-add-their-own/TrackedEdit.dc.html`), opened from a question's pencil with its words in the
 * address. As admin changes one (`generativeAsk.changeTrackedQuestion`): the new words are asked from the next monthly
 * check, and the old words' answers and searches come off the question.
 */
export default function ChangeTrackedQuestionPage() {
  const t = useTranslations("generativeSearch.tracked");
  const siteId = useSiteId();
  const router = useRouter();
  const params = useSearchParams();
  const query = sharedSiteQuery(params);
  const question = params.get("question") ?? "";
  const data = useQuery(api.generativeAsk.trackedQuestions, { siteId });
  const back = `${generativeTrackedPath(siteId)}${query}`;
  const found = data ? data.rows.find((row) => row.prompt === question) ?? null : undefined;
  // The question as the page opened on it: once saved, its old words leave the list, and the page must not say it's gone
  // on its way back.
  const [opened, setOpened] = useState<typeof found>(undefined);
  if (opened === undefined && found !== undefined) setOpened(found);

  return (
    <ChangeForm
      key={opened === undefined ? "loading" : opened ? "found" : "gone"}
      back={{ label: t("form.back"), href: back }}
      icon={<ListChecks className="h-6 w-6 text-brand" />}
      siteId={siteId}
      question={question}
      loading={opened === undefined}
      gone={opened === null}
      done={() => router.push(back)}
    />
  );
}

function ChangeForm({ back, icon, siteId, question, loading, gone, done }: {
  back: { label: string; href: string };
  icon: ReactNode;
  siteId: Id<"companyWebsites">;
  question: string;
  loading: boolean;
  gone: boolean;
  done: () => void;
}) {
  const t = useTranslations("generativeSearch.tracked");
  const change = useMutation(api.generativeAsk.changeTrackedQuestion);
  const action = useAdminAction({ scope: "generative-search-change-question" });
  const [text, setText] = useState(question);
  const words = text.trim().replace(/\s+/g, " ");

  const save = async () => {
    const outcome = await action.run(() => change({ siteId, prompt: question, to: words }), { fallbackMessage: t("form.changeFailed"), suppressErrorToast: true });
    if (outcome.ok) done();
  };

  return (
    <GenerativeForm
      back={back}
      icon={icon}
      title={t("form.changeTitle")}
      description={t("form.changeDescription")}
      card={t("form.card")}
      save={t("form.changeSave")}
      savingLabel={t("form.saving")}
      isSaving={action.isBusy()}
      canSave={!loading && Boolean(words) && words !== question}
      error={action.error}
      readOnly={t("form.readOnly")}
      gone={gone ? t("form.gone") : null}
      onSave={save}
    >
      <Field
        label={t("form.question")}
        hint={t("form.hint")}
        value={text}
        maxLength={MAX_PROMPT_LENGTH}
        required
        disabled={loading}
        onChange={(event) => setText(event.target.value)}
      />
    </GenerativeForm>
  );
}
