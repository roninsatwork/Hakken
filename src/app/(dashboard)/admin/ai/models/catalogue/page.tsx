"use client";

import { useState } from "react";
import { TableSearchInput } from "@/src/ui/components/screens/TableControls";
import { useMutation, usePaginatedQuery, useQuery } from "convex/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bot, List, RefreshCw } from "lucide-react";
import { useTranslations } from "next-intl";

import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { DataTable } from "@/src/ui/components/screens/DataTable";
import { TABLE_PAGE_SIZE } from "@/src/ui/components/screens/pagination";
import { SaveError } from "@/src/ui/components/screens/SaveControls";
import { PageHeader } from "@/src/ui/components/screens/PageHeader";
import { StatusLabel } from "@/src/ui/components/screens/StatusLabel";
import useDebounce from "@/src/hooks/useDebounce";
import { useAdminAction } from "@/src/hooks/useAdminAction";
import { isModelCostMeasurable } from "@/convex/utils/modelPricing";
import { buttonClasses } from "@/src/ui/components/screens/Button";
import { ControlsBox } from "@/src/ui/components/screens/ControlsBox";
import { TickSelect } from "@/src/ui/components/screens/TickSelect";
import { Switch } from "@/src/ui/components/screens/SettingsCard";
import {
  buildDefaultJobsByModelId,
  formatModelTag,
  getProviderDisplayName,
  type ModelStatusFilter,
} from "../_components/modelAdminUtils";

export default function AIModelCataloguePage() {
  const router = useRouter();
  const t = useTranslations("ai.models");
  const tc = useTranslations("ai.models.catalogue");
  const tShared = useTranslations("ai.models.shared");
  const toggleModelEnforcement = useMutation(api.aiModels.toggleModelEnforcement);
  const action = useAdminAction({ scope: "admin-ai-model-catalogue" });

  const [searchTerm, setSearchTerm] = useState("");
  const debouncedSearch = useDebounce(searchTerm, 400);
  // Tick lists (AGENTS.md: "Filters are tick lists"): models on to start, every provider ticked.
  const [statuses, setStatuses] = useState<string[]>(["active"]);
  const [pickedProviders, setPickedProviders] = useState<string[] | null>(null);
  const [page, setPage] = useState(1);
  const [modelError, setModelError] = useState("");
  const pageSize = TABLE_PAGE_SIZE;

  /**
   * A page at a time, out of what the database has actually returned.
   *
   * The query used to read up to 500 models and slice the page here. It now
   * pages in the database, so this holds only what has been fetched — and the
   * numbered pager pulls the next page in when the reader steps past the end.
   */
  const {
    results: fetchedModels,
    status: paginationStatus,
    loadMore,
  } = usePaginatedQuery(
    api.aiModels.getPaginatedModels,
    statuses.length === 0 || pickedProviders?.length === 0
      ? "skip"
      : {
        searchTerm: debouncedSearch,
        statusFilter: statuses.length === 1 ? (statuses[0] as ModelStatusFilter) : undefined,
        providers: pickedProviders ?? undefined,
      },
    { initialNumItems: pageSize }
  );
  // The pager wants a total, and a total means counting the catalogue on every
  // view — which is what the rollup exists to avoid. While a search or provider
  // filter is on, no rollup can know the answer, so the pager stops claiming one.
  const counts = useQuery(api.aiModels.getModelCounts);
  const providersResult = useQuery(api.aiModels.getProviders);
  const providers = Array.isArray(providersResult) ? providersResult : [];
  // What each model is actually doing, rather than which one carries the legacy
  // flag. Ten rows, unaffected by the page or the filters.
  const globalDefaultsResult = useQuery(api.aiModels.getGlobalModelDefaults);
  const defaultJobsByModelId = buildDefaultJobsByModelId(globalDefaultsResult);
  // Nothing ticked shows nothing, rather than waiting on a list never asked for.
  const nothingTicked = statuses.length === 0 || pickedProviders?.length === 0;
  const isLoading = !nothingTicked && paginationStatus === "LoadingFirstPage";
  const pageStart = (page - 1) * pageSize;
  const models = fetchedModels.slice(pageStart, pageStart + pageSize);
  const isFiltered = Boolean(debouncedSearch.trim()) || pickedProviders !== null;
  const totalIsKnown = !isFiltered && Boolean(counts?.computedAt) && !counts?.isPartial;
  const countFor = (status: string) => (counts ? (status === "active" ? counts.enabledModels : counts.totalModels - counts.enabledModels) : 0);
  const knownTotal = totalIsKnown && counts
    ? statuses.reduce((sum, status) => sum + countFor(status), 0)
    : fetchedModels.length;
  const totalCount = knownTotal;
  // When no rollup can answer, the only total anyone has is how much has been
  // fetched — which once made ceil(fetched / pageSize) the last page and greyed
  // out Next, so nothing past the first page could ever be reached. While the
  // database says there is more, there is at least one more page than that.
  const hasMore = paginationStatus === "CanLoadMore" || paginationStatus === "LoadingMore";
  const totalPages = Math.max(1, Math.ceil(knownTotal / pageSize) + (!totalIsKnown && hasMore ? 1 : 0));

  // Stepping past what has been fetched pulls the next page in first.
  const goToPage = (next: number) => {
    setPage(next);
    if (fetchedModels.length < next * pageSize && paginationStatus === "CanLoadMore") {
      loadMore(pageSize);
    }
  };
  const providerNameByKey = new Map(providers.map((provider) => [provider.providerKey, provider.displayName]));

  const handleSearchChange = (value: string) => {
    setSearchTerm(value);
    setPage(1);
  };

  const handleStatusesChange = (next: string[]) => {
    setStatuses(next);
    setPage(1);
  };

  const handleProvidersChange = (next: string[]) => {
    // Every provider ticked is no filter at all, so a provider added later shows too.
    setPickedProviders(next.length === providers.length ? null : next);
    setPage(1);
  };

  const toggleStatus = async (modelId: Id<"aiModels">, currentState: boolean) => {
    setModelError("");
    const outcome = await action.run(
      () => toggleModelEnforcement({ modelId, isEnabled: !currentState }),
      { key: `toggle:${modelId}`, suppressErrorToast: true, fallbackMessage: tc("updateFailed") },
    );
    if (!outcome.ok && outcome.message) setModelError(outcome.message);
  };

  return (
    <div className="flex flex-col gap-5 w-full h-full pb-12">
      <PageHeader
        icon={<List className="w-6 h-6 text-brand" />}
        title={tc("headerTitle")}
        description={tc("headerDescription")}
      />
      <SaveError>{modelError}</SaveError>

      {/* Search and both filters on one line. The original crammed three
          dropdowns and a toggle in beside the search box, squeezing its
          placeholder down to "Sea" — with two controls instead of four there is
          room for the search to grow and still read as a search box. */}
      <ControlsBox
        search={
          <TableSearchInput
            value={searchTerm}
            onChange={handleSearchChange}
            placeholder={tc("searchPlaceholder")}
            clearLabel={tc("clearSearch")}
          />
        }
      >
        <TickSelect
          label={tc("providerChip")}
          everyWord={tc("everyProvider")}
          choices={providers.map((provider) => ({ key: provider.providerKey, label: provider.displayName }))}
          ticked={pickedProviders ?? providers.map((provider) => provider.providerKey)}
          onChange={handleProvidersChange}
        />
        <TickSelect
          label={tc("showChip")}
          everyWord={tc("everyModel")}
          choices={[{ key: "active", label: tc("filterActive") }, { key: "inactive", label: tc("filterInactive") }]}
          ticked={statuses}
          onChange={handleStatusesChange}
          align="end"
        />
      </ControlsBox>

      <DataTable
        rows={nothingTicked ? [] : isLoading || (paginationStatus === "LoadingMore" && models.length === 0) ? undefined : models}
        rowKey={(model) => model._id}
        onRowClick={(model) => router.push(`/admin/ai/models/${model._id}`)}
        empty={{
          icon: <Bot className="w-8 h-8 text-muted/30" />,
          label: t("empty.title"),
          action: (
            <Link
              href="/admin/ai/models/providers"
              className={buttonClasses("outline", "mt-2")}
            >
              <RefreshCw className="w-4 h-4" />
              {tc("openProviders")}
            </Link>
          ),
        }}
        footer={{
          mode: "paged",
          page,
          totalPages,
          totalCount,
          pageSize,
          isLoading: paginationStatus === "LoadingMore",
          onPageChange: goToPage,
          labels: {
            empty: tc("footerEmpty"),
            // While more pages exist than have been fetched, the total is a
            // floor, not a count — the "+" keeps the pager from claiming a
            // finished number it does not have.
            showing: (start, end, total) => {
              const shownTotal = !totalIsKnown && hasMore ? `${total}+` : `${total}`;
              return isFiltered
                ? tc("showingMatching", { start, end, total: shownTotal })
                : tc("showingModels", { start, end, total: shownTotal });
            },
          },
        }}
        /* A model is a name, who supplies it, whether it is doing any job, and
           whether it is on. Capabilities and use cases were five to eight chips
           a row of provider metadata nobody could act on from here. */
        columns={[
          {
            key: "name",
            header: tc("columnName"),
            className: "w-[38%]",
            /* The name, and the id underneath so a developer can still match it
               to the provider's docs. Price belongs on the model's own page,
               where it is set. */
            cell: (model) => (
              <>
                <div className="text-[13px] font-semibold text-foreground truncate">
                  {model.friendlyName || model.displayName}
                </div>
                <div className="text-[11px] font-mono text-muted truncate mt-0.5">
                  {model.providerModelId || model.modelId}
                </div>
              </>
            ),
          },
          {
            key: "provider",
            header: tc("columnProvider"),
            className: "w-[20%]",
            cell: (model) => (
              <span className="text-[12px] text-secondary">
                {getProviderDisplayName(model.providerKey, providerNameByKey) ?? tShared("legacyProvider")}
              </span>
            ),
          },
          {
            key: "pricing",
            header: tc("columnPricing"),
            className: "w-[14%]",
            /* One word. Missing is worth colouring because it has a consequence:
               without a price the runtime cannot measure spend, so agents on
               this model are held to a smaller budget. */
            cell: (model) =>
              isModelCostMeasurable(model) ? (
                <span className="text-[12px] text-secondary">{tc("pricingAdded")}</span>
              ) : (
                <span className="text-[12px] text-warning">{tc("pricingMissing")}</span>
              ),
          },
          {
            key: "default",
            header: tc("columnDefault"),
            className: "w-[14%]",
            /* Yes or no, and nothing else. Naming the ten jobs here made one row
               three times taller than the rest. The answer comes from the jobs a
               model is really handling, not the `isDefault` flag, which is only
               the fourth thing the runtime tries. */
            cell: (model) => {
              const defaultJobs = defaultJobsByModelId.get(model.modelId) ?? [];
              return defaultJobs.length > 0 ? (
                // The label takes no title, so this wrapper carries the list of jobs.
                <span
                  title={tc("handlesTitle", { jobs: defaultJobs.map(formatModelTag).join(", ") })}
                  className="inline-flex"
                >
                  <StatusLabel tone="success">{tc("yes")}</StatusLabel>
                </span>
              ) : (
                <span className="text-[12px] text-muted">{tc("no")}</span>
              );
            },
          },
          {
            key: "active",
            header: tc("columnActive"),
            className: "w-[14%]",
            /* The column is the control. An Active column beside a separate
               Deactivate button would print the same fact twice. */
            cell: (model) => (
              // The kit's switch, with its state in words beside it.
              <span className="flex items-center gap-2">
                <Switch
                  label={model.isEnabled ? tc("ariaDeactivate", { name: model.friendlyName || model.displayName }) : tc("ariaActivate", { name: model.friendlyName || model.displayName })}
                  checked={model.isEnabled}
                  onChange={() => toggleStatus(model._id, model.isEnabled)}
                />
                <span className="text-[12px] text-secondary">
                  {model.isEnabled ? tc("active") : tc("inactive")}
                </span>
              </span>
            ),
          },
        ]}
      />
    </div>
  );
}
