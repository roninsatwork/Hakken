"use client";

import { useState } from "react";
import { useAction, useMutation } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { useTranslations } from "next-intl";
import { ArrowUpRight } from "lucide-react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { useCanWriteHere } from "@/src/ui/components/screens/AccessLevel";
import { Button } from "@/src/ui/components/screens/Button";
import { CompactList } from "@/src/ui/components/screens/CompactList";
import { Field } from "@/src/ui/components/screens/Field";
import { Notice } from "@/src/ui/components/screens/Notice";
import { SaveError } from "@/src/ui/components/screens/SaveControls";
import { FieldHint, SettingsCard } from "@/src/ui/components/screens/SettingsCard";
import { StatusLabel } from "@/src/ui/components/screens/StatusLabel";
import { useAdminAction } from "@/src/hooks/useAdminAction";
import { formatDayInWords, formatNumber } from "../../../../sites/_components/siteFormat";

type Sitemap = NonNullable<FunctionReturnType<typeof api.websiteSitemaps.mySitemap>>;
type SitemapFile = Sitemap["files"][number];
type Wrong = Exclude<FunctionReturnType<typeof api.websiteSitemaps.checkMySitemap>, "FOUND">;

/** Each reason a file wasn't read, by its code's first word (`SitemapProblem`), as the list says it. */
const FILE_WORDS: Readonly<Record<string, "tooBig" | "missing" | "notSitemap" | "otherWebsite" | "notReached" | "outOfTime" | "tooDeep">> = {
  TOO_LARGE: "tooBig", MISSING: "missing", NOT_A_SITEMAP: "notSitemap", OTHER_WEBSITE: "otherWebsite", TOO_DEEP: "tooDeep", UNREAD: "outOfTime",
};
const WRONG_WORDS: Readonly<Record<Wrong, "notSitemap" | "otherWebsite" | "notOpened" | "tooLarge">> = {
  NOT_A_SITEMAP: "notSitemap", OTHER_WEBSITE: "otherWebsite", NOT_OPENED: "notOpened", TOO_LARGE: "tooLarge",
};

/**
 * A website's sitemap in Settings (docs/plans/active/sitemap-and-freshness-plan-2026-12-18.md, boards 1 to 4; Anthony:
 * "i tnink we need to ask fo rit if we canot find it"). It's looked for first, and asked for only when it isn't found: an
 * address is checked on the website itself, and its pages are read straight away when there's a sitemap there. Or the
 * company says it hasn't got one. Once found, its files are listed, with any that weren't read and why.
 */
export function SiteSitemap({ siteId, sitemap }: { siteId: Id<"companyWebsites">; sitemap: Sitemap }) {
  const t = useTranslations("yourWebsites.site.sitemap");
  const mayChange = useCanWriteHere();
  const check = useAction(api.websiteSitemaps.checkMySitemap);
  const sayNone = useMutation(api.websiteSitemaps.sayNoSitemap);
  const action = useAdminAction({ scope: "settings-website-sitemap" });
  const [typed, setTyped] = useState<string | null>(null);
  const [wrong, setWrong] = useState<Wrong | null>(null);
  const [error, setError] = useState("");
  // "Add an address", pressed on a website said to have none.
  const [adding, setAdding] = useState(false);

  const { host, state } = sitemap;
  const found = state === "FOUND";
  const saidNone = state === "NONE" && !adding;
  const address = typed ?? sitemap.address ?? "";
  const busy = action.isBusy() || sitemap.reading;

  const onCheck = async () => {
    setError("");
    setWrong(null);
    const outcome = await action.run(() => check({ siteId, address }), { suppressErrorToast: true, fallbackMessage: t("errors.checkFailed") });
    if (!outcome.ok) setError(outcome.message);
    else if (outcome.data === "FOUND") {
      setTyped(null);
      setAdding(false);
    } else setWrong(outcome.data);
  };
  const onNone = async () => {
    setError("");
    setWrong(null);
    const outcome = await action.run(() => sayNone({ siteId }), { suppressErrorToast: true, fallbackMessage: t("errors.noneFailed") });
    if (!outcome.ok) setError(outcome.message);
    else {
      setTyped(null);
      setAdding(false);
    }
  };

  const asks = !found && !saidNone;
  const notice = sitemap.reading ? t("reading")
    : found ? (sitemap.failedDay ? t("failedSince", { host, date: formatDayInWords(sitemap.failedDay) }) : null)
      : saidNone || state === "NONE" ? null
        // Someone who can't add the address is told who can.
        : state === "NOT_READ" ? t(mayChange ? "notRead" : "notReadReader", { host })
          : state === "UNREACHABLE" ? t(mayChange ? "unreachable" : "unreachableReader", { host })
            : t(mayChange ? "notFound" : "notFoundReader", { host });

  return (
    <>
      {notice ? <Notice tone={sitemap.reading || state === "NOT_READ" ? "info" : "warning"}>{notice}</Notice> : null}
      <SettingsCard title={t("card")}>
        {saidNone ? (
          <>
            <StatusLabel tone="neutral">{t("noneStatus")}</StatusLabel>
            <FieldHint>{sitemap.collecting ? t("noneHintCollecting") : t("noneHint")}</FieldHint>
            {mayChange ? <div className="flex justify-end"><Button variant="outline" onClick={() => setAdding(true)}>{t("addAddress")}</Button></div> : null}
          </>
        ) : (
          <>
            {found ? (
              <div className="flex flex-wrap items-center gap-3 pb-2">
                <StatusLabel tone="success">{t("found")}</StatusLabel>
                <span className="text-[13px] text-secondary">{t("foundLine", { pages: sitemap.pages, date: sitemap.readDay ? formatDayInWords(sitemap.readDay) : "" })}</span>
              </div>
            ) : null}
            <Field
              label={t("label")}
              value={address}
              readOnly={!mayChange}
              placeholder={`https://${host}/sitemap.xml`}
              onChange={(event) => {
                setTyped(event.target.value);
                setWrong(null);
              }}
              hint={found ? (mayChange ? t("hintFound") : undefined) : t("hint", { host })}
              error={wrong ? t(`errors.${WRONG_WORDS[wrong]}`, { host }) : undefined}
            />
            <SaveError>{error}</SaveError>
            {mayChange ? (
              <div className="flex justify-end gap-3 pt-2">
                {asks && state !== "NOT_READ" ? <Button variant="outline" disabled={busy} onClick={onNone}>{t("none")}</Button> : null}
                <Button variant="brand" disabled={busy || address.trim() === ""} onClick={onCheck}>{action.isBusy() ? t("checking") : t("check")}</Button>
              </div>
            ) : null}
          </>
        )}
      </SettingsCard>
      {found ? (
        <SettingsCard title={t("files")}>
          <CompactList
            rows={sitemap.files}
            rowKey={(file) => file.url}
            empty={null}
            columns={[
              {
                key: "file",
                cell: (file) => (
                  <a href={file.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-[13px] text-foreground hover:underline">
                    {file.name}<ArrowUpRight className="h-3.5 w-3.5 text-muted" aria-hidden="true" />
                  </a>
                ),
              },
              { key: "state", cell: (file) => <FileState file={file} /> },
              {
                key: "pages",
                align: "right",
                className: "w-40",
                cell: (file) => (file.pages === 0
                  ? <span className="text-[12px] text-muted">–</span>
                  : <span className="font-mono text-[12px] text-foreground">{formatNumber(file.pages)}</span>),
              },
            ]}
          />
        </SettingsCard>
      ) : null}
    </>
  );
}

/** Whether a file was read: whole, up to the website's limit, or not at all and why. */
function FileState({ file }: { file: SitemapFile }) {
  const t = useTranslations("yourWebsites.site.sitemap.file");
  if (file.problem) return <StatusLabel tone="warning">{t(FILE_WORDS[file.problem.split(":")[0]] ?? "notReached")}</StatusLabel>;
  return file.cut ? <StatusLabel tone="warning">{t("cut", { pages: file.pages })}</StatusLabel> : <StatusLabel tone="success">{t("read")}</StatusLabel>;
}
