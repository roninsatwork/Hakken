"use client";

import { useMemo, useState } from "react";
import { useMutation } from "convex/react";
import { useLocale, useTranslations } from "next-intl";
import { X } from "lucide-react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { GOOGLE_COUNTRIES } from "@/convex/utils/countryCodes";
import { AddBar } from "@/src/ui/components/screens/AddBar";
import { CompactList } from "@/src/ui/components/screens/CompactList";
import { Notice } from "@/src/ui/components/screens/Notice";
import { SaveAction, SaveError } from "@/src/ui/components/screens/SaveControls";
import { Select } from "@/src/ui/components/screens/Select";
import { FieldHint, FieldLabel, SettingsCard } from "@/src/ui/components/screens/SettingsCard";
import { RowIconButton } from "@/src/ui/components/screens/Table";
import { TagLabel } from "@/src/ui/components/screens/TagLabel";
import { useAdminAction } from "@/src/hooks/useAdminAction";
import { countryName } from "@/src/app/(dashboard)/app/search-console/_components/countries";

/** Google's "we could not tell": never a country a website trades in. */
const UNKNOWN_COUNTRY = "zzz";

/**
 * A website's countries in Settings (clients-mix-build-plan-2026-12-05.md; drawn as `look/mixSite-1440.png`): the ones
 * it keeps, the first its main country, and a country added after them up to its limit. Taking one off or changing the
 * main one deletes its figures, so that stays the super admin's (Admin → the website → Where it trades). A country
 * added here and not saved yet can be taken off again.
 */
export function SiteCountries({ siteId, saved, limit }: { siteId: Id<"companyWebsites">; saved: string[]; limit: number }) {
  const t = useTranslations("yourWebsites.site.countries");
  const tCommon = useTranslations("common");
  const locale = useLocale();
  const addCountries = useMutation(api.websiteSettings.addMyCountries);
  const action = useAdminAction({ scope: "settings-website-countries" });

  // Every country Google names, in the reader's language and alphabet: worked out once per language.
  const named = useMemo(() => {
    const list = GOOGLE_COUNTRIES
      .filter((code) => code !== UNKNOWN_COUNTRY)
      .map((code) => ({ code, name: countryName(code, locale) ?? code.toUpperCase() }))
      .sort((left, right) => left.name.localeCompare(right.name, locale));
    return { list, byCode: new Map(list.map((country) => [country.code, country.name])) };
  }, [locale]);
  const nameOf = (code: string) => named.byCode.get(code) ?? code.toUpperCase();

  const [added, setAdded] = useState<string[]>([]);
  const [picked, setPicked] = useState("");
  const [error, setError] = useState("");
  const [isSaved, setIsSaved] = useState(false);

  const countries = [...saved, ...added.filter((code) => !saved.includes(code))];
  const full = countries.length >= limit;
  const choices = named.list.filter((country) => !countries.includes(country.code));

  const add = () => {
    if (!picked || full || countries.includes(picked)) return;
    setAdded([...added, picked]);
    setPicked("");
    setIsSaved(false);
  };

  const handleSave = async () => {
    setError("");
    setIsSaved(false);
    const outcome = await action.run(
      () => addCountries({ siteId, countries: added }),
      { suppressErrorToast: true, fallbackMessage: t("errors.saveFailed") },
    );
    if (outcome.ok) {
      setAdded([]);
      setIsSaved(true);
    } else setError(outcome.message);
  };

  return (
    <SettingsCard title={t("title")}>
      <Notice>{t("limit", { limit })}</Notice>
      <CompactList
        rows={countries}
        rowKey={(code) => code}
        empty={null}
        columns={[
          { key: "country", cell: (code) => <span className="text-[13px] text-foreground">{nameOf(code)}</span> },
          {
            key: "kept",
            align: "right",
            cell: (code) => (countries.indexOf(code) === 0
              ? <TagLabel>{t("main")}</TagLabel>
              : saved.includes(code) ? null : <TagLabel>{t("notSaved")}</TagLabel>),
          },
          {
            key: "takeOff",
            align: "right",
            className: "w-12",
            cell: (code) => (saved.includes(code) ? null : (
              <RowIconButton label={t("takeOff", { country: nameOf(code) })} onClick={() => setAdded(added.filter((kept) => kept !== code))}>
                <X className="h-4 w-4" />
              </RowIconButton>
            )),
          },
        ]}
      />
      <AddBar label={t("add")} disabled={!picked || full || action.isBusy()} disabledTip={full ? t("fullTip", { limit }) : undefined} onAdd={add}>
        <div className="flex min-w-[16rem] flex-1 flex-col gap-1.5">
          <FieldLabel htmlFor="settings-country">{t("addLabel")}</FieldLabel>
          <Select id="settings-country" value={picked} onChange={setPicked} disabled={full} className="w-full" selectClassName="h-[46px] rounded-[12px]">
            <option value="">{t("choose")}</option>
            {choices.map((country) => <option key={country.code} value={country.code}>{country.name}</option>)}
          </Select>
        </div>
      </AddBar>
      <FieldHint>{t("hint")}</FieldHint>
      <SaveError>{error}</SaveError>
      <div className="flex justify-end">
        <SaveAction
          onClick={handleSave}
          disabled={added.length === 0}
          isSaving={action.isBusy()}
          label={t("save")}
          savingLabel={tCommon("saving")}
          successLabel={t("saved")}
          showSuccess={isSaved}
        />
      </div>
    </SettingsCard>
  );
}
