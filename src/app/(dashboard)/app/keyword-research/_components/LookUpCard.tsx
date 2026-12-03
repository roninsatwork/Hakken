"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { useMutation } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { Search } from "lucide-react";
import { useTranslations } from "next-intl";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { useAdminAction } from "@/src/hooks/useAdminAction";
import { Field } from "@/src/ui/components/screens/Field";
import { PagePrimaryAction } from "@/src/ui/components/screens/PageHeader";
import { Select } from "@/src/ui/components/screens/Select";
import { FieldHint, SettingsCard } from "@/src/ui/components/screens/SettingsCard";
import { useCountryName } from "./ResearchCells";
import { lookupHref } from "./useLookup";

export type ResearchSetup = NonNullable<FunctionReturnType<typeof api.keywordResearch.researchSetup>>;

/** The keywords typed, split by commas or lines, each once however it was typed. */
export function typedKeywords(text: string): string[] {
  const seen = new Map<string, string>();
  for (const line of text.split(/[\n,]/)) {
    const words = line.trim().replace(/\s+/g, " ");
    if (words && !seen.has(words.toLowerCase())) seen.set(words.toLowerCase(), words);
  }
  return [...seen.values()];
}

/**
 * Look up (board LookUp2 of keyword-research-four-pages-plan-2026-12-03.md): one search line, several keywords split
 * by commas, up to the company's
 * limit; the country, opening on the chosen website's own; the website it is
 * measured against, or none. Look up writes the lookups and starts the
 * Keyword research agent, then opens the first lookup, which fills in as the
 * agent buys (docs/plans/active/keyword-research-plan.md).
 */
export function LookUpCard({ setup, siteId, onSiteId }: {
  setup: ResearchSetup;
  /** The website measured against, "" for none: the page's, so Start from a competitor follows it. */
  siteId: string;
  onSiteId: (siteId: string) => void;
}) {
  const t = useTranslations("keywordResearch.lookUp");
  const countryName = useCountryName();
  const router = useRouter();
  const lookUp = useMutation(api.keywordResearch.lookUp);
  const { run, isBusy } = useAdminAction({ scope: "keyword-research-look-up" });
  const homeOf = (site: string) => setup.websites.find((website) => website.siteId === site)?.homeCountry ?? null;
  const [country, setCountry] = useState<number>(homeOf(siteId) ?? setup.countries[0]?.code ?? 0);
  const [text, setText] = useState("");
  const keywords = typedKeywords(text);
  const limit = setup.limits.keywordsPerLookup;
  const tooMany = keywords.length > limit;
  const home = homeOf(siteId);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (keywords.length === 0 || tooMany) return;
    const outcome = await run(
      () => lookUp({ keywords, locationCode: country, ...(siteId ? { siteId: siteId as Id<"companyWebsites"> } : {}) }),
      { fallbackMessage: t("failed") },
    );
    if (outcome.ok && outcome.data.lookupIds[0]) router.push(lookupHref(outcome.data.lookupIds[0]));
  };

  const countryLabel = (code: number) => {
    const option = setup.countries.find((entry) => entry.code === code);
    const name = option ? countryName(option.code, option.label) : "";
    return code === home ? t("home", { country: name }) : name;
  };
  const host = setup.websites.find((website) => website.siteId === siteId)?.host ?? t("noWebsite");

  return (
    <SettingsCard title={t("lineTitle")}>
      <form onSubmit={submit} className="flex flex-col gap-3">
        <div className="flex flex-wrap items-end gap-3">
          <Field
            label={t("keywords")}
            labelHidden
            placeholder={t("placeholder")}
            value={text}
            onChange={(event) => setText(event.target.value)}
            wrapperClassName="flex-1"
            required
            error={tooMany ? t("tooMany", { count: keywords.length, limit }) : undefined}
          />
          <PagePrimaryAction type="submit" icon={<Search className="h-4 w-4" />} disabled={tooMany || isBusy()} className="h-[38px]">
            {isBusy() ? t("looking") : t("button")}
          </PagePrimaryAction>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Select value={String(country)} onChange={(value) => setCountry(Number(value))} chip={{ label: t("country"), choice: countryLabel(country) }} aria-label={t("country")}>
            {setup.countries.map((option) => (
              <option key={option.code} value={option.code}>{countryLabel(option.code)}</option>
            ))}
          </Select>
          <Select
            value={siteId}
            onChange={(value) => {
              onSiteId(value);
              // A website's own country is where its keywords are looked up first.
              const next = homeOf(value);
              if (next !== null) setCountry(next);
            }}
            chip={{ label: t("yourWebsite"), choice: host }}
            aria-label={t("yourWebsite")}
          >
            {setup.websites.map((website) => (
              <option key={website.siteId} value={website.siteId}>{website.host}</option>
            ))}
            <option value="">{t("noWebsite")}</option>
          </Select>
        </div>
        <FieldHint>{t("costCredits", { credits: setup.creditsPerKeyword, days: setup.limits.reuseDays })}</FieldHint>
      </form>
    </SettingsCard>
  );
}
