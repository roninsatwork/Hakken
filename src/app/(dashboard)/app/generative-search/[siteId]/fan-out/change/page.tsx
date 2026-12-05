"use client";

import { useState, type ReactNode } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useMutation, useQuery } from "convex/react";
import { useTranslations } from "next-intl";
import { Telescope } from "lucide-react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { generativeFanOutPath } from "@/convex/utils/generativeSearchPaths";
import { useAdminAction } from "@/src/hooks/useAdminAction";
import { Field } from "@/src/ui/components/screens/Field";
import { useSiteId } from "../../../../sites/_components/useSite";
import { sharedSiteQuery } from "../../../../sites/_components/useSiteParam";
import { GenerativeForm } from "../../../_components/GenerativeForm";

/**
 * Fan-out queries → Change the search (clients-make-their-own-changes-plan-2026-12-05.md; drawn as
 * `docs/plans/assets/clients-add-their-own/FanOutEdit.dc.html`), opened from a search's pencil with its question and
 * its words in the address. The old search comes off the question's list for good, with every way of wording it, and
 * the new words take its place (`siteFanOutChanges.changeSiteFanOutQuery`). It stays under its question.
 */
export default function ChangeFanOutSearchPage() {
  const t = useTranslations("generativeSearch.fanOut");
  const siteId = useSiteId();
  const router = useRouter();
  const params = useSearchParams();
  const query = sharedSiteQuery(params);
  const question = params.get("question") ?? "";
  const search = params.get("search") ?? "";
  const answer = useQuery(api.siteAngles.listAngles, { siteId });
  const back = `${generativeFanOutPath(siteId)}${query}`;
  const found = answer ? [...answer.rows, ...answer.added].find((row) => row.prompt === question && row.query === search) ?? null : undefined;
  // The search as the page opened on it: once saved, it leaves the list, and the page must not say it's gone on its way back.
  const [opened, setOpened] = useState<typeof found>(undefined);
  if (opened === undefined && found !== undefined) setOpened(found);

  const frame = {
    back: { label: t("form.back"), href: back },
    icon: <Telescope className="h-6 w-6 text-brand" />,
    title: t("form.changeTitle"),
    description: t("form.changeDescription"),
  };
  // The words to start from come from the list, so the field waits for it and starts again once it's read; a search
  // gone from it says so.
  return (
    <ChangeForm
      key={opened === undefined ? "loading" : opened?.key ?? "gone"}
      {...frame}
      siteId={siteId}
      question={question}
      search={search}
      initial={opened?.queryText ?? ""}
      loading={opened === undefined}
      gone={opened === null}
      tracking={answer?.tracking ?? null}
      done={() => router.push(back)}
    />
  );
}

function ChangeForm({ back, icon, title, description, siteId, question, search, initial, loading, gone, tracking, done }: {
  back: { label: string; href: string };
  icon: ReactNode;
  title: string;
  description: string;
  siteId: Id<"companyWebsites">;
  question: string;
  search: string;
  initial: string;
  loading: boolean;
  gone: boolean;
  tracking: { count: number; limit: number } | null;
  done: () => void;
}) {
  const t = useTranslations("generativeSearch.fanOut");
  const change = useMutation(api.siteFanOutChanges.changeSiteFanOutQuery);
  const action = useAdminAction({ scope: "site-fan-out-change" });
  const [text, setText] = useState(initial);

  const save = async () => {
    const outcome = await action.run(() => change({ siteId, prompt: question, from: search, queryText: text.trim() }), { fallbackMessage: t("form.changeFailed"), suppressErrorToast: true });
    if (outcome.ok) done();
  };

  return (
    <GenerativeForm
      back={back}
      icon={icon}
      title={title}
      description={description}
      card={t("form.card")}
      notice={tracking ? t("table.tracking", { count: tracking.count, limit: tracking.limit }) : null}
      save={t("form.changeSave")}
      savingLabel={t("form.saving")}
      isSaving={action.isBusy()}
      canSave={!loading && Boolean(text.trim()) && text.trim().toLowerCase() !== search}
      error={action.error}
      readOnly={t("form.readOnly")}
      gone={gone ? t("form.gone") : null}
      onSave={save}
    >
      <Field label={t("form.search")} value={text} required disabled={loading} hint={t("form.for", { question })} onChange={(event) => setText(event.target.value)} />
    </GenerativeForm>
  );
}
