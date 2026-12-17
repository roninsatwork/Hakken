"use client";

import { useParams } from "next/navigation";
import { Sparkles } from "lucide-react";
import { useTranslations } from "next-intl";
import HakkenEmptyState from "@/src/ui/components/feedback/HakkenEmptyState";
import { useEngineLabel } from "@/src/ui/components/seo/engineLabel";
import { ChartCard } from "@/src/ui/components/screens/ChartCard";
import { CompactList } from "@/src/ui/components/screens/CompactList";
import { DetailHeader } from "@/src/ui/components/screens/PageHeader";
import { SettingsCard } from "@/src/ui/components/screens/SettingsCard";
import { StatusLabel } from "@/src/ui/components/screens/StatusLabel";
import { TagLabel } from "@/src/ui/components/screens/TagLabel";
import { answersSees } from "@/convex/utils/sees/research";
import { ExternalUrlCell } from "../../../../sites/_components/SiteCells";
import { MarkedHost } from "../../../../sites/_components/SiteMark";
import { useWhoWord } from "../../../_components/AnswerParts";
import { headerDay } from "../../../_components/KeywordPills";
import { ResearchAnswer } from "../../../_components/ResearchAnswer";
import { ResearchFrame } from "../../../_components/ResearchFrame";
import { ResearchSees } from "../../../_components/ResearchSees";
import { readableAddress, withoutTracking } from "../../../_components/researchWords";
import { lookupHref, useLookupAnswers, useLookupId, useLookupOverview } from "../../../_components/useLookup";

/** A host as the answers keep a cited page's: lower case, without "www.". */
const bareHost = (host: string) => host.toLowerCase().replace(/^www\./, "");

/**
 * An AI platform's answer (board AiAnswer of keyword-research-four-pages-plan-2026-12-03.md), opened from its row on
 * What the AI says: the answer word for word, the brands it names in order with whose each is, and the pages it cites
 * as its sources. Reading it asks nothing: the answer is the one What the AI says bought.
 */
export default function AnswerPage() {
  const t = useTranslations("keywordResearch.answer");
  const ta = useTranslations("keywordResearch.ai");
  const tp = useTranslations("keywordResearch.page");
  const engineLabel = useEngineLabel();
  const whoWord = useWhoWord();
  const params = useParams<{ engine: string }>();
  const lookupId = useLookupId();
  const lookup = useLookupOverview();
  const answers = useLookupAnswers();
  if (!lookup || answers === undefined) return null;

  const engineKey = decodeURIComponent(params.engine);
  const engine = answers?.engines.find((row) => row.engine === engineKey) ?? null;
  const back = { label: ta("title"), href: lookupHref(lookupId, "ai") };
  const icon = <Sparkles className="h-6 w-6 text-brand" />;
  if (!answers || !engine) {
    return (
      <ResearchFrame current="past" header={<DetailHeader back={back} icon={icon} title={ta("title")} />}>
        <HakkenEmptyState icon={Sparkles} title={t("notFoundTitle")} description={t("notFoundBody")} />
      </ResearchFrame>
    );
  }

  const name = engineLabel(engine.engine);
  const ownHost = answers.host ? bareHost(answers.host) : null;
  const rivals = new Set(answers.rivalHosts);
  const citedWho = (host: string) => (ownHost && bareHost(host) === ownHost ? "YOU" : rivals.has(bareHost(host)) ? "RIVAL" : null);
  const rivalsNamed = engine.named.filter((entry) => entry.who === "RIVAL").length;
  const yours = engine.cited.filter((source) => citedWho(source.host) === "YOU").length;
  return (
    <ResearchFrame
      current="past"
      header={
        <DetailHeader
          back={back}
          icon={icon}
          title={t("title", { engine: name })}
          description={answers.question ? t("description", { engine: name, prompt: answers.question }) : t("descriptionNoPrompt", { engine: name })}
          pills={
            <>
              {!answers.host || !engine.answered ? null : engine.yourPlace !== null ? (
                <StatusLabel tone="success">{ta("namesYouAt", { place: engine.yourPlace, count: engine.named.length })}</StatusLabel>
              ) : (
                <StatusLabel tone="neutral">{ta("doesNotNameYou")}</StatusLabel>
              )}
              {answers.askedAt ? <TagLabel>{tp("askedOn", { day: headerDay(answers.askedAt) })}</TagLabel> : null}
            </>
          }
        />
      }
    >
      {/* What Hakken sees on every screen: the same findings as What the AI says, across all four answers. */}
      <ResearchSees screen="ai" seen={answersSees(answers)} />
      <SettingsCard title={t("theAnswer")}>
        {engine.answered && engine.answer.trim().length > 0 ? (
          <ResearchAnswer answer={engine.answer} cited={engine.cited} names={answers.yourNames} others={answers.rivalNames} />
        ) : (
          <p className="text-[13px] text-muted">{t("noAnswer", { engine: name })}</p>
        )}
      </SettingsCard>

      <ChartCard
        title={t("brands")}
        hint={answers.host ? `${t("brandsHint", { count: engine.named.length })} ${t("rivalsLine", { count: rivalsNamed })}` : t("brandsHint", { count: engine.named.length })}
      >
        <CompactList
          rows={engine.named.map((entry, index) => ({ ...entry, place: index + 1 }))}
          rowKey={(row) => `${row.place}-${row.host}`}
          searchText={(row) => row.host}
          empty={t("brandsEmpty")}
          columns={[
            { key: "place", header: t("place"), className: "w-[96px]", cell: (row) => <span className="font-mono text-[12px] tabular-nums text-foreground">{row.place}</span> },
            { key: "brand", header: ta("brand"), className: "max-w-0", cell: (row) => <MarkedHost host={row.host} owned={row.who === "YOU"} /> },
            { key: "who", header: ta("who"), className: "w-[200px]", cell: (row) => <span className="text-[13px] text-secondary">{whoWord(row.who)}</span> },
          ]}
        />
      </ChartCard>

      <ChartCard
        title={ta("aiCitations")}
        hint={answers.host ? `${t("citationsHint", { count: engine.cited.length })} ${t("yoursLine", { count: yours })}` : t("citationsHint", { count: engine.cited.length })}
      >
        <CompactList
          rows={engine.cited.map((source, index) => ({ ...source, url: withoutTracking(source.url), place: index + 1 }))}
          rowKey={(row) => `${row.place}-${row.url}`}
          searchText={(row) => `${row.host} ${row.url}`}
          empty={t("citationsEmpty")}
          columns={[
            { key: "place", header: t("place"), className: "w-[96px]", cell: (row) => <span className="font-mono text-[12px] tabular-nums text-foreground">{row.place}</span> },
            {
              key: "page",
              header: t("page"),
              className: "max-w-0",
              cell: (row) => (
                <MarkedHost host={bareHost(row.host)} owned={citedWho(row.host) === "YOU"}>
                  {/* Only a web page is a link: the addresses come from the AI platform, not from us. */}
                  {/^https?:\/\//i.test(row.url)
                    ? <ExternalUrlCell url={row.url} label={readableAddress(row.url).replace(/\/$/, "")} cut />
                    : <span className="block truncate text-[12px] text-muted">{row.url}</span>}
                </MarkedHost>
              ),
            },
            { key: "who", header: ta("who"), className: "w-[200px]", cell: (row) => <span className="text-[13px] text-secondary">{whoWord(citedWho(row.host))}</span> },
          ]}
        />
      </ChartCard>
    </ResearchFrame>
  );
}
