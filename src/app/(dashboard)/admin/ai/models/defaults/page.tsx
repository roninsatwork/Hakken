"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useMutation, useQuery } from "convex/react";
import { AlertTriangle, ArrowLeftRight, Cpu, Info, Loader2 } from "lucide-react";

import { api } from "@/convex/_generated/api";
import { SaveError } from "@/src/ui/components/screens/SaveControls";
import { PageHeader, PagePrimaryAction } from "@/src/ui/components/screens/PageHeader";
import { DataTable } from "@/src/ui/components/screens/DataTable";
import { Notice } from "@/src/ui/components/screens/Notice";
import { Tooltip } from "@/src/ui/components/screens/Tooltip";
import { useAdminAction } from "@/src/hooks/useAdminAction";
import { canProviderServeUseCase } from "@/convex/aiModelService";
import { Button, buttonClasses } from "@/src/ui/components/screens/Button";
import { Select } from "@/src/ui/components/screens/Select";
import { useCanWriteHere, WriteButton } from "@/src/ui/components/screens/AccessLevel";
import {
  describeModelUseCase,
  formatModelDisplayName,
  formatModelPrices,
  formatModelTag,
  getProviderDisplayName,
  modelSupportsUseCase,
  type GlobalDefaultRow,
} from "../_components/modelAdminUtils";
import { swapTotal, useModelSwapWords, type SwapCount } from "../_components/useModelSwapWords";

const PRICE_CLASS = "font-mono text-[12.5px] text-secondary";

/**
 * Which model does each job, with one button that swaps a model for another everywhere at once (Anthony, 19 December 2026;
 * docs/plans/active/swap-a-model-plan-2026-12-19.md). It took the place of "Use one model for every job", which set the platform's jobs
 * alone, all of them, and left the agents with a model of their own behind.
 */
export default function AIModelDefaultsPage() {
  const t = useTranslations("ai.models.defaults");
  const tShared = useTranslations("ai.models.shared");
  const router = useRouter();
  const canWriteHere = useCanWriteHere();
  const sayCount = useModelSwapWords();
  // Only models that can actually be chosen: switched on, on a provider that's switched on. Names, providers, jobs and the two
  // prices, not every model's prose.
  const allModelsResult = useQuery(api.aiModels.getModelPickerOptions, {});
  const providersResult = useQuery(api.aiModels.getProviders);
  const globalDefaultsResult = useQuery(api.aiModels.getGlobalModelDefaults);
  const lastSwap = useQuery(api.modelSwap.getLastModelSwap, {});
  const setGlobalModelDefault = useMutation(api.aiModels.setGlobalModelDefault);
  const clearGlobalModelDefault = useMutation(api.aiModels.clearGlobalModelDefault);
  const undoModelSwap = useMutation(api.modelSwap.undoModelSwap);
  const action = useAdminAction({ scope: "admin-ai-model-defaults" });

  const [defaultsError, setDefaultsError] = useState("");
  const [undone, setUndone] = useState<{ moved: SwapCount; model: string } | null>(null);

  const allModels = Array.isArray(allModelsResult) ? allModelsResult : [];
  const providers = Array.isArray(providersResult) ? providersResult : [];
  const providerNameByKey = new Map(providers.map((provider) => [provider.providerKey, provider.displayName]));
  const globalDefaults = (globalDefaultsResult && "defaults" in globalDefaultsResult
    ? globalDefaultsResult.defaults
    : []) as GlobalDefaultRow[];
  const isLoading = allModelsResult === undefined || providersResult === undefined || globalDefaultsResult === undefined;

  const setPlatformDefault = async (useCase: string, modelId: string) => {
    setDefaultsError("");
    const outcome = await action.run(
      () => (modelId ? setGlobalModelDefault({ useCase, modelId }) : clearGlobalModelDefault({ useCase })),
      { key: `default:${useCase}`, suppressErrorToast: true },
    );
    if (!outcome.ok && outcome.message) {
      setDefaultsError(t("updateFailed", { useCase: formatModelTag(useCase), message: outcome.message }));
    }
  };

  const undo = async () => {
    if (!lastSwap) return;
    setDefaultsError("");
    const outcome = await action.run(() => undoModelSwap({ id: lastSwap.id }), { key: "undo-swap", suppressErrorToast: true });
    if (outcome.ok) setUndone({ moved: outcome.data, model: formatModelDisplayName({ displayName: lastSwap.from }) });
    else if (outcome.message) setDefaultsError(t("undoFailed", { message: outcome.message }));
  };

  /** A default's price, one column for what's read and one for what's written. */
  const price = (row: GlobalDefaultRow, side: "in" | "out") => {
    if (action.isBusy(`default:${row.useCase}`)) {
      return side === "in" ? null : <Loader2 className="inline-block h-4 w-4 animate-spin text-brand" aria-hidden="true" />;
    }
    const model = allModels.find((entry) => entry.modelId === row.default?.modelId);
    return <span className={PRICE_CLASS}>{formatModelPrices(model)[side]}</span>;
  };

  return (
    <div className="flex flex-col gap-6 w-full h-full pb-12">
      <PageHeader
        icon={<Cpu className="w-6 h-6 text-brand" />}
        title={t("headerTitle")}
        description={t("headerDescription")}
        action={
          <PagePrimaryAction variant="brand" icon={<ArrowLeftRight className="h-4 w-4" aria-hidden="true" />} onClick={() => router.push("/admin/ai/models/defaults/swap")}>
            {t("swapButton")}
          </PagePrimaryAction>
        }
      />
      <SaveError>{defaultsError}</SaveError>

      {lastSwap ? (
        <Notice
          tone="done"
          action={canWriteHere && lastSwap.canUndo ? (
            <WriteButton type="button" className={buttonClasses("quiet")} disabled={action.isBusy("undo-swap")} onClick={undo}>
              {t("undo")}
            </WriteButton>
          ) : undefined}
        >
          {t("swapped", { what: sayCount(lastSwap.stillThere), count: swapTotal(lastSwap.stillThere), model: formatModelDisplayName({ displayName: lastSwap.to }) })}
          {lastSwap.canUndo ? null : ` ${t("undoNeedsOld", { model: formatModelDisplayName({ displayName: lastSwap.from }) })}`}
        </Notice>
      ) : undone && swapTotal(undone.moved) > 0 ? (
        <Notice>{t("undone", { what: sayCount(undone.moved), count: swapTotal(undone.moved), model: undone.model })}</Notice>
      ) : null}

      <DataTable
        rows={isLoading ? undefined : globalDefaults}
        rowKey={(row) => row.useCase}
        empty={{ icon: <Cpu className="w-8 h-8 text-muted/30" />, label: t("empty") }}
        footer={{
          mode: "paged",
          page: 1,
          totalPages: 1,
          totalCount: globalDefaults.length,
          pageSize: Math.max(globalDefaults.length, 1),
          isLoading,
          onPageChange: () => {},
          labels: {
            empty: t("empty"),
            showing: (_start, _end, total) => t("showing", { count: total }),
          },
        }}
        columns={[
          {
            key: "job",
            header: t("columnJob"),
            className: "w-[30%] min-w-[160px]",
            cell: (row) => {
              const name = formatModelTag(row.useCase);
              const words = describeModelUseCase(row.useCase);
              return (
                <span className="flex items-center gap-2 text-[13px] text-foreground">
                  <span className="truncate">{name}</span>
                  {words ? (
                    <Tooltip label={tShared(words)} side="below">
                      <Button variant="icon" aria-label={t("aboutJob", { job: name })} className="p-0 text-muted hover:bg-transparent">
                        <Info className="h-3.5 w-3.5" aria-hidden="true" />
                      </Button>
                    </Tooltip>
                  ) : null}
                </span>
              );
            },
          },
          {
            key: "model",
            header: t("columnModel"),
            className: "w-[42%]",
            cell: (row) => {
              // Only models that can do this job, so nobody picks one that fails when it runs.
              const candidates = allModels.filter((model) =>
                model.isEnabled
                && modelSupportsUseCase(model, row.useCase)
                && canProviderServeUseCase(model.providerKey, row.useCase)
              );
              // A default can be set to a model this row wouldn't offer. A browser then shows the first option, "No platform
              // default", for a job that has one, so the model that's set is always an option, marked as unable to do it.
              const selectedModelId = row.default?.modelId ?? "";
              const isStranded = Boolean(selectedModelId)
                && !candidates.some((model) => model.modelId === selectedModelId);
              // One that's switched off isn't in the picker's list at all, so its name comes with the default itself.
              const strandedModel = isStranded ? allModels.find((model) => model.modelId === selectedModelId) : undefined;
              const strandedName = formatModelDisplayName(strandedModel ?? row.default?.model ?? { modelId: selectedModelId });

              return (
                <span className="flex items-center gap-2">
                  <Select
                    bare
                    aria-label={t("modelFor", { job: formatModelTag(row.useCase) })}
                    value={selectedModelId}
                    disabled={!canWriteHere || action.isBusy(`default:${row.useCase}`)}
                    onChange={(next) => setPlatformDefault(row.useCase, next)}
                    className="w-full min-w-0"
                    selectClassName={isStranded ? "border-warning/50" : undefined}
                  >
                    <option value="">{t("noPlatformDefault")}</option>
                    {isStranded && (
                      <option value={selectedModelId}>{t(strandedModel ? "cannotDoJob" : "switchedOff", { name: strandedName })}</option>
                    )}
                    {candidates.map((model) => (
                      <option key={model.modelId} value={model.modelId}>
                        {formatModelDisplayName(model)} · {getProviderDisplayName(model.providerKey, providerNameByKey) ?? tShared("legacyProvider")}
                      </option>
                    ))}
                  </Select>
                  {isStranded ? (
                    <Tooltip label={t("strandedWarning")} side="below" align="end">
                      <Button variant="icon" aria-label={t("strandedLabel")} className="shrink-0 p-0 text-warning hover:bg-transparent hover:text-warning">
                        <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                      </Button>
                    </Tooltip>
                  ) : null}
                </span>
              );
            },
          },
          { key: "priceIn", header: t("columnPriceIn"), align: "right", cell: (row) => price(row, "in") },
          { key: "priceOut", header: t("columnPriceOut"), align: "right", cell: (row) => price(row, "out") },
        ]}
      />
    </div>
  );
}
