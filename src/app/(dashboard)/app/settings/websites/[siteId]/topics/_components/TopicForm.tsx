"use client";

import { useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { useMutation, useQuery } from "convex/react";
import { useTranslations } from "next-intl";
import { Network, Sparkles } from "lucide-react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { COVERS_LENGTH, TOPIC_NAME_LENGTH } from "@/convex/utils/keyTopics";
import { useAdminAction } from "@/src/hooks/useAdminAction";
import { useCanWriteHere } from "@/src/ui/components/screens/AccessLevel";
import { Button } from "@/src/ui/components/screens/Button";
import { Field, TextAreaField } from "@/src/ui/components/screens/Field";
import { Notice } from "@/src/ui/components/screens/Notice";
import { DetailHeader } from "@/src/ui/components/screens/PageHeader";
import { SaveAction, SaveError } from "@/src/ui/components/screens/SaveControls";
import { Select } from "@/src/ui/components/screens/Select";
import { FieldLabel, SettingsCard } from "@/src/ui/components/screens/SettingsCard";

/**
 * A topic's own page, or a new one's where `topicId` is null: its name, what it covers and, for one that's saved, joining
 * another topic to it. Suggest what it covers reads the website's own pages and fills the box. Nothing is saved until Save.
 */
export function TopicForm({ topicId }: { topicId: Id<"keyTopics"> | null }) {
  const t = useTranslations("yourWebsites.topics");
  const router = useRouter();
  const canWrite = useCanWriteHere();
  const siteId = useParams<{ siteId: string }>().siteId as Id<"companyWebsites">;
  const listHref = `/app/settings/websites/${siteId}/topics`;
  const data = useQuery(api.keyTopics.myKeyTopics, { siteId });
  const create = useMutation(api.keyTopics.addKeyTopic);
  const update = useMutation(api.keyTopics.saveKeyTopic);
  const join = useMutation(api.keyTopics.joinKeyTopics);
  const suggest = useMutation(api.keyTopics.suggestWhatItCovers);
  const action = useAdminAction({ scope: "key-topic" });

  const [adopted, setAdopted] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [covers, setCovers] = useState("");
  const [other, setOther] = useState("");
  const [justSaved, setJustSaved] = useState(false);
  const [error, setError] = useState("");
  const [joinError, setJoinError] = useState("");
  /** The press whose answer is on its way, the words it replaced and the name it found nothing for. */
  const [press, setPress] = useState<number | null>(null);
  const [mine, setMine] = useState<string | null>(null);
  const [nothingFor, setNothingFor] = useState<string | null>(null);
  const suggestion = useQuery(api.keyTopics.mySuggestion, press === null ? "skip" : { siteId, press });

  const topic = topicId ? data?.topics.find((row) => row._id === topicId) : undefined;
  // What's saved is adopted once for each saved state, so an edit in progress survives the page's figures coming again.
  const savedKey = topic ? JSON.stringify([topic.name, topic.covers]) : null;
  if (topic && savedKey !== adopted) {
    setAdopted(savedKey);
    setName(topic.name);
    setCovers(topic.covers);
  }
  // Null where somebody else's press took this one's place: there is no answer to wait for.
  if (press !== null && suggestion !== undefined && suggestion?.status !== "READING") {
    setPress(null);
    if (!suggestion || suggestion.status === "FAILED") setError(t("readFailed"));
    else if (!suggestion.covers) setNothingFor(suggestion.name);
    else {
      if (covers.trim() && covers !== suggestion.covers) setMine(covers);
      setCovers(suggestion.covers);
      setJustSaved(false);
    }
  }

  const back = { label: t("title"), href: listHref };
  const icon = <Network className="h-6 w-6 text-brand" />;
  if (data === undefined) return <p className="text-[13px] text-secondary">{t("loading")}</p>;
  if (topicId && !topic) {
    return (
      <>
        <DetailHeader back={back} icon={icon} title={t("title")} />
        <Notice>{t("edit.gone")}</Notice>
      </>
    );
  }

  const asking = press !== null || action.isBusy("suggest");
  const named = name.trim() !== "";
  const changed = named && (!topic || name.trim() !== topic.name || covers.trim() !== topic.covers);
  const others = data.topics.filter((row) => row._id !== topicId);
  const picked = others.find((row) => row._id === other);

  const run = async <T,>(key: string, work: () => Promise<T>, failed: string, say: (message: string) => void): Promise<T | null> => {
    say("");
    const outcome = await action.run(work, { key, suppressErrorToast: true, fallbackMessage: failed });
    if (outcome.ok) return outcome.data;
    if (!outcome.deduplicated) say(outcome.message);
    return null;
  };
  const save = async () => {
    setJustSaved(false);
    const saved = await run("save", async () => {
      if (topicId) await update({ siteId, topicId, name, covers });
      else await create({ siteId, name, covers });
      return true;
    }, t(topicId ? "edit.failed" : "add.failed"), setError);
    if (!saved) return;
    setMine(null);
    if (topicId) setJustSaved(true);
    else router.push(listHref);
  };
  const askForIt = async () => {
    setNothingFor(null);
    setMine(null);
    const started = await run("suggest", () => suggest({ siteId, name }), t("readFailed"), setError);
    if (started) setPress(started.press);
  };
  const joinThem = async () => {
    if (!topicId || !picked) return;
    if (await run("join", () => join({ siteId, topicId, otherId: picked._id }), t("join.failed"), setJoinError)) {
      setOther("");
      setMine(null);
    }
  };

  return (
    <>
      <DetailHeader back={back} icon={icon} title={topic ? topic.name : t("add.title")} description={topic ? undefined : t("add.description")} />
      <SettingsCard title={t("edit.card")}>
        <Field
          id="topic-name"
          label={t("edit.name")}
          hint={t("edit.nameHint")}
          placeholder={t("edit.namePlaceholder")}
          maxLength={TOPIC_NAME_LENGTH}
          value={name}
          disabled={!canWrite}
          onChange={(event) => {
            setName(event.target.value);
            setJustSaved(false);
          }}
        />
        <TextAreaField
          id="topic-covers"
          label={t("edit.covers")}
          hint={t("edit.coversHint")}
          placeholder={t("edit.coversPlaceholder")}
          error={nothingFor ? t("edit.nothing", { name: nothingFor }) : undefined}
          rows={3}
          maxLength={COVERS_LENGTH}
          value={covers}
          disabled={!canWrite || asking}
          onChange={(event) => {
            setCovers(event.target.value);
            setJustSaved(false);
            setNothingFor(null);
          }}
        />
        {canWrite ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              {/* A disabled button shows no tooltip, so the reason sits on what holds it. */}
              <span title={named ? t("credits", { count: data.credits }) : t("edit.nameFirst")}>
                <Button variant="quiet" className="inline-flex items-center gap-2" disabled={asking || !named} onClick={() => void askForIt()}>
                  <Sparkles className="h-4 w-4" />
                  {asking ? t("edit.reading") : t("edit.suggest")}
                </Button>
              </span>
              {mine !== null && !asking ? (
                <Button variant="quiet" onClick={() => {
                  setCovers(mine);
                  setMine(null);
                }}>{t("edit.putBack")}</Button>
              ) : null}
            </div>
            <SaveAction onClick={() => void save()} isSaving={action.isBusy("save")} disabled={!changed || asking} label={topic ? t("edit.save") : t("add.save")} savingLabel={t("edit.saving")} successLabel={t("edit.saved")} showSuccess={justSaved} />
          </div>
        ) : null}
        {error ? <SaveError>{error}</SaveError> : null}
      </SettingsCard>
      {topic && others.length > 0 && canWrite ? (
        <SettingsCard title={t("join.title")}>
          <p className="max-w-2xl text-[12px] leading-relaxed text-secondary">
            {picked ? t("join.becomes", { other: picked.name, name: topic.name }) : t("join.choose", { name: topic.name })}
          </p>
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="flex w-full max-w-sm flex-col gap-2">
              <FieldLabel htmlFor="join-topic">{t("join.other")}</FieldLabel>
              <Select id="join-topic" className="w-full" value={other} onChange={setOther}>
                <option value="">{t("join.pick")}</option>
                {others.map((row) => <option key={row._id} value={row._id}>{row.name}</option>)}
              </Select>
            </div>
            {/* Joining uses what's saved, so a change still in the boxes is saved first. */}
            <Button variant="quiet" disabled={!picked || asking || changed || action.isBusy("join")} title={picked && changed ? t("join.saveFirst") : undefined} onClick={() => void joinThem()}>{t("join.confirm")}</Button>
          </div>
          {joinError ? <SaveError>{joinError}</SaveError> : null}
        </SettingsCard>
      ) : null}
    </>
  );
}
