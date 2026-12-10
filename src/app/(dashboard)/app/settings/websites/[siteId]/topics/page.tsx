"use client";

import { useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { useMutation, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { useTranslations } from "next-intl";
import { Network, Pencil, Plus, ScanSearch, Trash2 } from "lucide-react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { wordStartMatcher } from "@/convex/utils/wordStarts";
import { useAdminAction } from "@/src/hooks/useAdminAction";
import { useCanWriteHere } from "@/src/ui/components/screens/AccessLevel";
import { Button } from "@/src/ui/components/screens/Button";
import { ConfirmationModal } from "@/src/ui/components/screens/ConfirmationModal";
import { DataTable } from "@/src/ui/components/screens/DataTable";
import { Notice } from "@/src/ui/components/screens/Notice";
import { PageHeader, PagePrimaryAction } from "@/src/ui/components/screens/PageHeader";
import { SaveError } from "@/src/ui/components/screens/SaveControls";
import { RowActions, RowIconButton } from "@/src/ui/components/screens/Table";
import { TableBar } from "@/src/ui/components/screens/TableBar";
import { useSitePager } from "../../../../sites/_components/useSitePagedTable";
import { useSiteSearch } from "../../../../sites/_components/useSiteParam";
import { useSiteSortedList } from "../../../../sites/_components/useSiteSort";
import { TOPIC_SORTS, useTopicColumns } from "./_components/useTopicColumns";

type Topic = FunctionReturnType<typeof api.keyTopics.myKeyTopics>["topics"][number];

/**
 * Settings → Your websites → a website → Key topics (Anthony, 10 December 2026: "Yes, build it"; drawn in
 * `docs/plans/assets/key-topics/`): what the business wants people to find it for on Google. A row opens its own page, and
 * the bin removes it after a yes. Add topics from your website reads the website's own pages and offers what isn't here.
 */
export default function KeyTopicsPage() {
  const t = useTranslations("yourWebsites.topics");
  const router = useRouter();
  const canWrite = useCanWriteHere();
  const siteId = useParams<{ siteId: string }>().siteId as Id<"companyWebsites">;
  const base = `/app/settings/websites/${siteId}/topics`;
  const data = useQuery(api.keyTopics.myKeyTopics, { siteId });
  const find = useMutation(api.keyTopics.findMyTopics);
  const removeTopic = useMutation(api.keyTopics.removeKeyTopic);
  const action = useAdminAction({ scope: "key-topics" });
  const [removing, setRemoving] = useState<Topic | null>(null);
  const [error, setError] = useState("");
  const [removeError, setRemoveError] = useState("");

  const [search, setSearch, term] = useSiteSearch();
  const matches = wordStartMatcher(term.toLowerCase());
  const matching = data?.topics.filter((row) => !matches || matches(row.name) || matches(row.covers));
  const { rows, tableSort } = useSiteSortedList(matching, TOPIC_SORTS, { opening: "topic", name: (row) => row.name });
  const pages = useSitePager(data ? rows : undefined, { isLoading: data === undefined });
  const columns = useTopicColumns();
  const full = data !== undefined && data.topics.length >= data.limit;
  const open = (row: Topic) => router.push(`${base}/${row._id}`);

  const readWebsite = async () => {
    setError("");
    const outcome = await action.run(() => find({ siteId }), { key: "find", suppressErrorToast: true, fallbackMessage: t("readFailed") });
    if (outcome.ok) router.push(`${base}/website`);
    else if (!outcome.deduplicated) setError(outcome.message);
  };
  const closeRemove = () => {
    setRemoveError("");
    setRemoving(null);
  };
  const removeNow = async () => {
    if (!removing) return;
    setRemoveError("");
    const outcome = await action.run(() => removeTopic({ siteId, topicId: removing._id }), { key: "remove", suppressErrorToast: true, fallbackMessage: t("remove.failed") });
    if (outcome.ok) closeRemove();
    else if (!outcome.deduplicated) setRemoveError(outcome.message);
  };

  return (
    <>
      <PageHeader
        icon={<Network className="h-5 w-5 text-brand" />}
        title={t("title")}
        description={t("description")}
        action={canWrite ? (
          // A disabled button shows no tooltip, so the reason sits on what holds them.
          <div className="flex shrink-0 flex-wrap items-center gap-3" title={full ? t("fullTip", { limit: data.limit }) : undefined}>
            <Button variant="quiet" className="inline-flex items-center gap-2" title={data && !full ? t("credits", { count: data.credits }) : undefined} disabled={full || data === undefined || action.isBusy("find")} onClick={() => void readWebsite()}>
              <ScanSearch className="h-4 w-4" />
              {t("fromWebsite.title")}
            </Button>
            <PagePrimaryAction variant="brand" icon={<Plus className="h-4 w-4" />} disabled={full || data === undefined} onClick={() => router.push(`${base}/add`)}>
              {t("add.title")}
            </PagePrimaryAction>
          </div>
        ) : undefined}
      />
      {error ? <SaveError>{error}</SaveError> : null}
      {data?.allFromWebsite && canWrite ? <Notice>{t("cameFrom")}</Notice> : null}
      <DataTable
        rows={pages.pageRows}
        rowKey={(row) => row._id}
        onRowClick={open}
        search={{ value: search, onChange: setSearch, placeholder: t("search") }}
        cardHeader={<TableBar footer={pages.footer} noun="topics" title={t("tableTitle")} />}
        empty={{ icon: <Network className="h-8 w-8 text-muted/30" />, label: term ? t("noMatch") : t(canWrite ? "empty" : "none") }}
        footer={pages.footer}
        sort={tableSort}
        columns={[
          ...columns,
          {
            key: "actions",
            hiddenHeader: t("columns.actions"),
            align: "right",
            className: "w-24",
            cell: (row) => (
              <RowActions alwaysVisible>
                <RowIconButton navigates label={t("change", { name: row.name })} onClick={() => open(row)}>
                  <Pencil className="h-4 w-4" />
                </RowIconButton>
                <RowIconButton tone="danger" label={t("remove.label", { name: row.name })} onClick={() => setRemoving(row)}>
                  <Trash2 className="h-4 w-4" />
                </RowIconButton>
              </RowActions>
            ),
          },
        ]}
      />
      <ConfirmationModal
        isOpen={removing !== null}
        onClose={closeRemove}
        title={t("remove.title")}
        cancelLabel={t("remove.keep")}
        confirmLabel={t("remove.confirm")}
        isSubmitting={action.isBusy("remove")}
        onConfirm={() => void removeNow()}
        error={removeError}
      >
        {t(data?.topics.length === 1 ? "remove.last" : "remove.body", { name: removing?.name ?? "" })}
      </ConfirmationModal>
    </>
  );
}
