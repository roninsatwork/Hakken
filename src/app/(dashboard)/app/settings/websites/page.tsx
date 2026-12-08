"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useMutation, useQuery } from "convex/react";
import { useTranslations } from "next-intl";
import { Globe, Plus, Trash2 } from "lucide-react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { wordStartMatcher } from "@/convex/utils/wordStarts";
import { useAdminAction } from "@/src/hooks/useAdminAction";
import { useCanWriteHere } from "@/src/ui/components/screens/AccessLevel";
import { ConfirmationModal } from "@/src/ui/components/screens/ConfirmationModal";
import { DataTable } from "@/src/ui/components/screens/DataTable";
import { Notice } from "@/src/ui/components/screens/Notice";
import { PageHeader, PagePrimaryAction } from "@/src/ui/components/screens/PageHeader";
import { StatusLabel } from "@/src/ui/components/screens/StatusLabel";
import { RowActions, RowIconButton } from "@/src/ui/components/screens/Table";
import { TableBar } from "@/src/ui/components/screens/TableBar";
import { formatNumber } from "../../sites/_components/siteFormat";
import { SiteMark } from "../../sites/_components/SiteMark";
import { useSitePager } from "../../sites/_components/useSitePagedTable";
import { useSiteSearch } from "../../sites/_components/useSiteParam";
import { useSiteSortedList, type SiteSortColumns } from "../../sites/_components/useSiteSort";

type Row = { siteId: Id<"companyWebsites">; host: string; settingUp: boolean; tracked: number; searches: number; questions: number };

const SORTS: SiteSortColumns<Row, "host" | "status" | "tracked" | "searches" | "questions"> = {
  host: { value: (row) => row.host, first: "asc" },
  status: { value: (row) => (row.settingUp ? 0 : 1), first: "desc" },
  tracked: { value: (row) => row.tracked, first: "desc" },
  searches: { value: (row) => row.searches, first: "desc" },
  questions: { value: (row) => row.questions, first: "desc" },
};

/** A count in its column, in the numbers' font. */
const count = (value: number) => <span className="font-mono text-[12px] tabular-nums text-foreground">{formatNumber(value)}</span>;

/**
 * Settings → Your websites (docs/plans/active/clients-mix-build-plan-2026-12-05.md; drawn as
 * `docs/plans/assets/clients-add-websites/look/websites-1440.png`): the company's own websites, each with what's tracked
 * for it. A click opens the website's settings. The company's admin adds a website on its own page (`add/page.tsx`) and
 * removes one with its bin, after a yes or no that says what goes (Anthony, 5 December 2026: "how can I add more than one
 * website, this was the brief too"; drawn as `remove-1440.png`). Removing deletes the websites tracked against it, and
 * only this company's hold (`websiteSettings.removeMyWebsite`). Everyone else sees the list without the buttons.
 */
export default function YourWebsitesPage() {
  const t = useTranslations("yourWebsites.list");
  const router = useRouter();
  const websites = useQuery(api.websiteSettings.myWebsites, {});
  const [search, setSearch, term] = useSiteSearch();
  const matches = wordStartMatcher(term.toLowerCase());
  const matching = websites?.filter((row) => !matches || matches(row.host));
  const { rows, tableSort } = useSiteSortedList(matching, SORTS, { opening: "host", name: (row) => row.host });
  const pages = useSitePager(websites ? rows : undefined, { isLoading: websites === undefined });
  const settingUp = websites?.filter((row) => row.settingUp) ?? [];
  const canChange = useCanWriteHere();
  const remove = useMutation(api.websiteSettings.removeMyWebsite);
  const { run, isBusy, error, clearError } = useAdminAction({ scope: "settings-remove-website" });
  const [removing, setRemoving] = useState<Row | null>(null);

  return (
    <>
      <PageHeader
        divider
        icon={<Globe className="h-6 w-6 text-brand" />}
        title={t("title")}
        description={t("description")}
        action={<PagePrimaryAction icon={<Plus className="h-4 w-4" />} onClick={() => router.push("/app/settings/websites/add")}>{t("add")}</PagePrimaryAction>}
      />
      {settingUp.map((row) => <Notice key={row.siteId}>{t("settingUp", { host: row.host })}</Notice>)}
      <DataTable
        rows={pages.pageRows}
        rowKey={(row) => row.siteId}
        onRowClick={(row) => router.push(`/app/settings/websites/${row.siteId}`)}
        search={{ value: search, onChange: setSearch, placeholder: t("search") }}
        cardHeader={<TableBar footer={pages.footer} noun="websites" counted={false} title={t("tableTitle")} description={t("tableHint")} />}
        empty={{ icon: <Globe className="h-8 w-8 text-muted/30" />, label: term ? t("noMatch") : t("empty") }}
        footer={pages.footer}
        sort={tableSort}
        columns={[
          {
            key: "host",
            header: t("columns.website"),
            sortable: true,
            cell: (row) => <span className="flex items-center gap-2"><SiteMark host={row.host} iconUrl={null} owned /><span className="text-[13px] text-foreground">{row.host}</span></span>,
          },
          {
            key: "status",
            header: t("columns.status"),
            sortable: true,
            cell: (row) => (row.settingUp
              ? <StatusLabel tone="info" icon="waiting">{t("status.settingUp")}</StatusLabel>
              : <StatusLabel tone="success">{t("status.ready")}</StatusLabel>),
          },
          { key: "tracked", header: <span title={t("columns.trackedFull")}>{t("columns.tracked")}</span>, align: "right", sortable: true, cell: (row) => count(row.tracked) },
          { key: "searches", header: <span title={t("columns.searchesFull")}>{t("columns.searches")}</span>, align: "right", sortable: true, cell: (row) => count(row.searches) },
          { key: "questions", header: <span title={t("columns.questionsFull")}>{t("columns.questions")}</span>, align: "right", sortable: true, cell: (row) => count(row.questions) },
          // The bin, for the company's admin alone.
          ...(canChange ? [{
            key: "remove",
            hiddenHeader: t("columns.remove"),
            align: "right" as const,
            className: "w-px",
            cell: (row: Row) => (
              <RowActions alwaysVisible>
                <RowIconButton label={t("remove", { host: row.host })} onClick={() => setRemoving(row)}>
                  <Trash2 className="h-4 w-4" />
                </RowIconButton>
              </RowActions>
            ),
          }] : []),
        ]}
      />

      <ConfirmationModal
        isOpen={removing !== null}
        onClose={() => { setRemoving(null); clearError(); }}
        title={t("confirm.title")}
        cancelLabel={t("confirm.keep")}
        confirmLabel={t("confirm.remove")}
        isSubmitting={isBusy("remove")}
        error={error}
        onConfirm={async () => {
          if (!removing) return;
          const outcome = await run(() => remove({ siteId: removing.siteId }), { key: "remove", fallbackMessage: t("confirm.failed"), suppressErrorToast: true });
          if (outcome.ok) setRemoving(null);
        }}
      >
        <p>{t("confirm.body", { host: removing?.host ?? "" })}</p>
        {/* The websites tracked against it go too, said before "You can't undo this" so the warning comes last. */}
        {removing && removing.tracked > 0 ? <p>{t("confirm.tracked", { count: removing.tracked })}</p> : null}
        <p>{t("confirm.more")}</p>
      </ConfirmationModal>
    </>
  );
}
