"use client";

import { useState } from "react";
import { useAction, useMutation } from "convex/react";
import { useTranslations } from "next-intl";
import { Plug } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { Button } from "@/src/ui/components/screens/Button";
import { Field } from "@/src/ui/components/screens/Field";
import { Notice } from "@/src/ui/components/screens/Notice";
import { PageHeader, PagePrimaryAction } from "@/src/ui/components/screens/PageHeader";
import { SettingsCard } from "@/src/ui/components/screens/SettingsCard";
import { SaveError } from "@/src/ui/components/screens/SaveControls";
import { useAdminAction } from "@/src/hooks/useAdminAction";
import { StatusLabel } from "@/src/ui/components/screens/StatusLabel";
import { ConnectionLines, lastUpdate } from "../../../sites/_components/ConnectionLines";
import { formatDay } from "../../../sites/_components/siteFormat";
import { useClaritySiteId, useClarityStatus } from "../../_components/useClarity";

/**
 * Clarity's Connection (docs/plans/active/insights-analyst-plan.md §7b, phase 15): the three steps to connect a website's
 * Clarity project, a Data Export token pasted here, tested with one ask and kept with the other connections, never shown
 * again. Connected, it says how the figures get here in Search Console's Connection lines, as drawn on "Microsoft Clarity,
 * redrawn" (docs/plans/active/clarity-picks-build-plan-2026-11-23.md; Anthony, 23 November 2026, "this is good"): a status
 * line, then plain sentences, then Disconnect.
 */
export default function ClarityConnectionPage() {
  const t = useTranslations("clarity.connection");
  const siteId = useClaritySiteId();
  const status = useClarityStatus();
  const connect = useAction(api.clarity.connectClarity);
  const disconnect = useMutation(api.clarity.disconnectClarity);
  const action = useAdminAction({ scope: "clarity-connection" });
  const [token, setToken] = useState("");
  const [problem, setProblem] = useState("");
  const connection = status?.connection;
  const connected = connection?.status === "CONNECTED";
  const onConnect = async () => {
    setProblem("");
    const outcome = await action.run(() => connect({ siteId, token }), { key: "connect", suppressErrorToast: true, fallbackMessage: t("failed") });
    if (!outcome.ok) setProblem(outcome.message);
    else if (!outcome.data.ok) setProblem(outcome.data.problem ?? t("failed"));
    else setToken("");
  };
  return (
    <>
      <PageHeader
        icon={<Plug className="h-5 w-5 text-brand" />}
        title={t("title")}
        description={t("description")}
      />
      {connected ? (
        <>
          <ConnectionLines
            status={connection?.problem
              ? <StatusLabel tone="warning" size="md">{t("status.notUpdating")}</StatusLabel>
              : <StatusLabel tone="success" size="md">{connection?.oldestDay ? t("status.workingSince", { day: formatDay(connection.oldestDay) }) : t("status.working")}</StatusLabel>}
            lines={[
              t("lines.source"),
              t(`lines.${lastUpdate(connection?.lastCollectedAt ?? null, connection?.newestDay ?? null).key}`, lastUpdate(connection?.lastCollectedAt ?? null, connection?.newestDay ?? null).values),
              ...(connection?.oldestDay ? [t("lines.history", { day: formatDay(connection.oldestDay) })] : []),
              t("lines.keeps"),
              status?.host ? t("lines.reads", { host: connection?.projectName ?? status.host }) : t("lines.readsPlain"),
              // Clarity's ten asks a day, said rather than hidden (agents-and-clarity-plan.md, CC3).
              t("lines.asks", { used: connection?.asksToday ?? 0 }),
            ]}
          />
          {connection?.problem ? <Notice tone="warning">{connection.problem}</Notice> : null}
          <div className="flex flex-col items-start gap-2">
            <Button variant="outline" onClick={() => void action.run(() => disconnect({ siteId }), { key: "disconnect", fallbackMessage: t("failed") })} disabled={action.isBusy()}>{t("disconnectPlain")}</Button>
            <p className="text-[12px] text-muted">{t("disconnectHint")}</p>
          </div>
        </>
      ) : (
        <SettingsCard title={t("connectTitle")}>
          {connection?.status === "NEEDS_RECONNECT" ? <Notice tone="warning">{connection.problem ?? t("refused")}</Notice> : null}
          <p className="max-w-2xl text-[13px] text-foreground">{t("stepOne")}</p>
          <p className="max-w-2xl text-[13px] text-foreground">{t("stepTwo")}</p>
          <Field label={t("stepThree")} hint={t("tokenHint")} type="password" value={token} onChange={(event) => setToken(event.target.value)} autoComplete="off" />
          <SaveError>{problem}</SaveError>
          <div className="flex justify-end border-t border-border-dim pt-4">
            <PagePrimaryAction variant="brand" onClick={onConnect} disabled={action.isBusy() || token.trim().length === 0}>{t("connect")}</PagePrimaryAction>
          </div>
        </SettingsCard>
      )}
      {connected ? null : <Notice>{t("limits")}</Notice>}
    </>
  );
}
