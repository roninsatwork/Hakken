"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useMutation } from "convex/react";
import { Plug } from "lucide-react";
import { useTranslations } from "next-intl";
import { api } from "@/convex/_generated/api";
import { useAdminAction } from "@/src/hooks/useAdminAction";
import { Button } from "@/src/ui/components/screens/Button";
import { ListTable } from "@/src/ui/components/screens/ListTable";
import { Notice } from "@/src/ui/components/screens/Notice";
import { DetailHeader } from "@/src/ui/components/screens/PageHeader";
import { TickCell } from "@/src/ui/components/screens/TableTicks";
import { CUT_COLUMN } from "../../../../sites/_components/SiteCells";
import { useSitePager } from "../../../../sites/_components/useSitePagedTable";
import { useSiteSearch } from "../../../../sites/_components/useSiteParam";
import { formatNumber } from "../../../../sites/_components/siteFormat";
import { addressRowsOf, type AddressRow } from "../../../_components/connectionAddresses";
import { useAnalyticsHref, useAnalyticsSiteId, useAnalyticsStatus, type AnalyticsStatus } from "../../../_components/useAnalytics";

/**
 * A website's web addresses, and whose events count (conversion-addresses-plan.md): a page of its own since 18 December 2026,
 * opened from Connection, which had this table under its events (Anthony: "One table a page"). Reading, the ticks are off and
 * Change turns them on; the website's own address always counts. Saving keeps the events as they are. On a connected website a
 * change of addresses collects its figures again, as it did on Connection. It asks Google for nothing itself.
 */
export default function AnalyticsAddressesPage() {
  const t = useTranslations("googleAnalytics.counts.addresses");
  const tc = useTranslations("googleAnalytics.connection");
  const status = useAnalyticsStatus();
  const siteId = useAnalyticsSiteId();
  const hrefFor = useAnalyticsHref(siteId);
  const changing = useSearchParams().get("change") === "1";
  return (
    <div className="flex flex-col gap-9">
      <DetailHeader back={{ label: tc("title"), href: hrefFor("connection") }} icon={<Plug className="h-5 w-5 text-brand" />} title={t("title")} description={t("description")} />
      {status?.connection?.events
        ? <Addresses key={changing ? "editing" : "reading"} status={status} editing={changing && status.canManage} />
        : status ? <Notice>{t("notYet")}</Notice> : null}
    </div>
  );
}

function Addresses({ status, editing }: { status: AnalyticsStatus; editing: boolean }) {
  const t = useTranslations("googleAnalytics.counts");
  const router = useRouter();
  const siteId = useAnalyticsSiteId();
  const hrefFor = useAnalyticsHref(siteId);
  const save = useMutation(api.googleAnalyticsConnect.saveWhatCounts);
  const { run, isBusy } = useAdminAction({ scope: "google-analytics-addresses" });
  const connection = status.connection!;
  const [ticks, setTicks] = useState<Record<string, boolean>>({});
  const [text, setText, term] = useSiteSearch();
  const tickOf = (row: AddressRow) => row.own || (row.held ? ticks[row.host] ?? row.held.counted : false);
  const search = term.toLowerCase();
  const rows = addressRowsOf(connection, status.host);
  const pager = useSitePager(rows.filter((row) => !search || row.host.toLowerCase().includes(search)), { isLoading: false });
  // A website still choosing its events, or connected: a disconnected one's addresses are read, never changed.
  const canChange = status.canManage && (connection.status === "CONNECTED" || connection.status === "COUNTING");
  return (
    <>
      <ListTable<AddressRow>
        noun="addresses"
        // On a connected website the figures are collected again with the addresses saved, months past and all.
        summary={editing && connection.status === "CONNECTED" ? <span className="text-[12px] text-secondary">{t("addresses.changing")}</span> : undefined}
        rows={pager.pageRows}
        rowKey={(row) => row.host}
        actions={!editing && canChange ? <Button variant="quiet" className="px-3 py-2 text-[12px]" onClick={() => router.push(hrefFor("connection/addresses", { change: "1" }))}>{t("change")}</Button> : undefined}
        search={{ value: text, onChange: setText, placeholder: t("addresses.search") }}
        empty={{ icon: <Plug className="h-8 w-8 text-muted/30" />, label: t("addresses.empty") }}
        footer={pager.footer}
        columns={[
          { key: "host", header: t("addresses.address"), className: `${CUT_COLUMN.first} min-w-[160px]`, cell: (row) => <span className="block truncate text-[13px] text-foreground" title={row.host}>{row.host}</span> },
          { key: "tick", header: t("columns.counts"), className: "relative", cell: (row) => <TickCell label={row.host} checked={tickOf(row)} disabled={!editing || !canChange || row.held === null} onChange={(checked) => setTicks((before) => ({ ...before, [row.host]: checked }))} /> },
          { key: "why", header: t("addresses.what"), cell: (row) => <span className="text-[12.5px] text-secondary">{t(`addresses.why.${row.why}`)}</span> },
          { key: "events", header: t("columns.times"), align: "right", cell: (row) => <span className="font-mono text-[13px] text-foreground">{formatNumber(row.events)}</span> },
        ]}
      />
      {editing && canChange ? (
        <div className="flex flex-wrap items-center gap-3">
          <Button
            variant="brand"
            disabled={isBusy()}
            onClick={async () => {
              const addresses = rows.flatMap((row) => (row.held ? [{ host: row.host, counted: tickOf(row) }] : []));
              const outcome = await run(() => save({ siteId, events: [], addresses, addressesOnly: true }), { fallbackMessage: t("addresses.failed") });
              if (outcome.ok) router.push(hrefFor("connection/addresses", { change: "0" }));
            }}
          >
            {t("save", { count: rows.filter(tickOf).length })}
          </Button>
          <Button variant="ghost" onClick={() => router.push(hrefFor("connection/addresses", { change: "0" }))}>{t("cancel")}</Button>
        </div>
      ) : null}
    </>
  );
}
