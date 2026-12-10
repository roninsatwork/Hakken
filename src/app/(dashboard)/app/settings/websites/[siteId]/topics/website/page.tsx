"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { useMutation, useQuery } from "convex/react";
import { useTranslations } from "next-intl";
import { Network, Plus, ScanSearch } from "lucide-react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { useAdminAction } from "@/src/hooks/useAdminAction";
import { useCanWriteHere } from "@/src/ui/components/screens/AccessLevel";
import { Button } from "@/src/ui/components/screens/Button";
import { Checkbox } from "@/src/ui/components/screens/Checkbox";
import { DataTable } from "@/src/ui/components/screens/DataTable";
import { Notice } from "@/src/ui/components/screens/Notice";
import { DetailHeader, PagePrimaryAction } from "@/src/ui/components/screens/PageHeader";
import { SaveError } from "@/src/ui/components/screens/SaveControls";
import { TableBar } from "@/src/ui/components/screens/TableBar";
import { useSitePager } from "../../../../../sites/_components/useSitePagedTable";
import { useSiteSortedList } from "../../../../../sites/_components/useSiteSort";
import { TOPIC_SORTS, useTopicColumns } from "../_components/useTopicColumns";

/**
 * Key topics → Add topics from your website: what the website's own service or product pages show it sells, less what its
 * topics cover already, every one ticked. Nothing is added until it's pressed. The button on Key topics starts the
 * reading, so opening or reloading this page shows the last one and reads nothing.
 */
export default function TopicsFromWebsitePage() {
  const t = useTranslations("yourWebsites.topics");
  const router = useRouter();
  const canWrite = useCanWriteHere();
  const siteId = useParams<{ siteId: string }>().siteId as Id<"companyWebsites">;
  const listHref = `/app/settings/websites/${siteId}/topics`;
  const read = useQuery(api.keyTopics.myFoundTopics, { siteId });
  const find = useMutation(api.keyTopics.findMyTopics);
  const addFound = useMutation(api.keyTopics.addFoundTopics);
  const action = useAdminAction({ scope: "key-topics-website" });
  const [off, setOff] = useState<ReadonlySet<string>>(new Set());
  const [error, setError] = useState("");
  const columns = useTopicColumns();

  // Opened by its address with nothing read yet: the button that reads is on the list.
  const nothingRead = read === null;
  useEffect(() => {
    if (nothingRead) router.replace(listHref);
  }, [nothingRead, router, listHref]);

  const done = read?.status === "DONE";
  const found = done ? read.topics : [];
  const { rows, tableSort } = useSiteSortedList(found, TOPIC_SORTS, { opening: "topic", name: (row) => row.name });
  const pages = useSitePager(rows);
  const ticked = found.filter((row) => !off.has(row.name));
  const tick = (name: string) => setOff((now) => {
    const next = new Set(now);
    if (!next.delete(name)) next.add(name);
    return next;
  });

  const addTicked = async () => {
    if (!read) return;
    setError("");
    const outcome = await action.run(() => addFound({ siteId, press: read.press, names: ticked.map((row) => row.name) }), { key: "add", suppressErrorToast: true, fallbackMessage: t("add.failed") });
    if (outcome.ok) router.push(listHref);
    else if (!outcome.deduplicated) setError(outcome.message);
  };
  const readAgain = async () => {
    setError("");
    const outcome = await action.run(() => find({ siteId }), { key: "find", suppressErrorToast: true, fallbackMessage: t("readFailed") });
    if (!outcome.ok && !outcome.deduplicated) setError(outcome.message);
  };

  return (
    <>
      <DetailHeader
        back={{ label: t("title"), href: listHref }}
        icon={<ScanSearch className="h-6 w-6 text-brand" />}
        title={t("fromWebsite.title")}
        description={found.length > 0 ? t("fromWebsite.found", { sells: read?.sells ?? "SERVICE" }) : undefined}
        action={found.length > 0 ? (
          <PagePrimaryAction variant="brand" icon={<Plus className="h-4 w-4" />} disabled={ticked.length === 0 || action.isBusy("add")} onClick={() => void addTicked()}>
            {t("fromWebsite.add", { count: ticked.length })}
          </PagePrimaryAction>
        ) : undefined}
      />
      {error ? <SaveError>{error}</SaveError> : null}
      {read?.status === "READING" ? <Notice>{t("fromWebsite.reading")}</Notice> : null}
      {read?.status === "FAILED" ? (
        <>
          <Notice>{t("readFailed")}</Notice>
          {canWrite ? (
            <div>
              <Button variant="quiet" disabled={action.isBusy("find")} onClick={() => void readAgain()}>{t("fromWebsite.again")}</Button>
            </div>
          ) : null}
        </>
      ) : null}
      {done && found.length === 0 ? <Notice>{read.hasTopics ? t("fromWebsite.nothing", { sells: read.sells }) : t("fromWebsite.noneFound")}</Notice> : null}
      {found.length > 0 ? (
        <DataTable
          rows={pages.pageRows}
          rowKey={(row) => row.name}
          onRowClick={(row) => tick(row.name)}
          cardHeader={<TableBar footer={pages.footer} noun="topics" title={t("fromWebsite.tableTitle")} />}
          empty={{ icon: <Network className="h-8 w-8 text-muted/30" />, label: t("noMatch") }}
          footer={pages.footer}
          sort={tableSort}
          columns={[
            {
              key: "tick",
              hiddenHeader: t("fromWebsite.tick"),
              className: "w-12",
              cell: (row) => (
                <span onClick={(event) => event.stopPropagation()}>
                  <Checkbox labelHidden label={t("fromWebsite.tickOne", { name: row.name })} checked={!off.has(row.name)} onChange={() => tick(row.name)} />
                </span>
              ),
            },
            ...columns,
          ]}
        />
      ) : null}
    </>
  );
}
