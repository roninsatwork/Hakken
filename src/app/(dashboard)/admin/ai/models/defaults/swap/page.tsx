"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useMutation, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { ArrowLeftRight, Cpu, ListChecks } from "lucide-react";

import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { DEFAULT_MODEL_USE_CASES, MODEL_SWAP_UNDO_DAYS } from "@/convex/aiModelService";
import { useAdminAction } from "@/src/hooks/useAdminAction";
import { RecordLinkCell } from "@/src/app/(dashboard)/app/sites/_components/SiteCells";
import { useCanWriteHere } from "@/src/ui/components/screens/AccessLevel";
import { Button } from "@/src/ui/components/screens/Button";
import { ConfirmationModal } from "@/src/ui/components/screens/ConfirmationModal";
import { DataTable } from "@/src/ui/components/screens/DataTable";
import { DetailHeader } from "@/src/ui/components/screens/PageHeader";
import { SectionBar } from "@/src/ui/components/screens/SectionBar";
import { Select } from "@/src/ui/components/screens/Select";
import { TICK_COLUMN, TickCell } from "@/src/ui/components/screens/TableTicks";
import { formatModelDisplayName, formatModelPrices, formatModelTag } from "../../_components/modelAdminUtils";
import { swapTotal, useModelSwapWords, type SwapCount } from "../../_components/useModelSwapWords";

const DEFAULTS_HREF = "/admin/ai/models/defaults";

type Choices = FunctionReturnType<typeof api.modelSwap.getModelSwapChoices>;
type Use = Choices["uses"][number];
type Model = Choices["models"][number];

/** The platform's jobs, in the Defaults page's order, then companies' own choices, then agents, by name. */
const KIND_ORDER = { job: 0, company: 1, agent: 2 } as const;
const jobOrder = (use: Use) => (use.kind === "job" ? (DEFAULT_MODEL_USE_CASES as readonly string[]).indexOf(use.useCase) : 0);

const count = (uses: Use[]): SwapCount => ({
  jobs: uses.filter((use) => use.kind === "job").length,
  companies: uses.filter((use) => use.kind === "company").length,
  agents: uses.filter((use) => use.kind === "agent").length,
});

/** What was agreed to, held from the moment the question opens: the list behind it moves on as soon as the swap is saved. */
type Asked = { fromModelId: string; toModelId: string; jobIds: Id<"aiModelDefaults">[]; agentIds: Id<"agents">[]; title: string; body: string };

/**
 * Put one model in another's place: what will change, ticked, and a yes or no before it does. Only the model moves, never a
 * thinking level (docs/plans/active/swap-a-model-plan-2026-12-19.md).
 */
export default function SwapModelPage() {
  const t = useTranslations("ai.models.swap");
  const router = useRouter();
  const canWriteHere = useCanWriteHere();
  const sayCount = useModelSwapWords();
  const choices = useQuery(api.modelSwap.getModelSwapChoices, {});
  const swapModel = useMutation(api.modelSwap.swapModel);
  const action = useAdminAction({ scope: "admin-ai-model-swap" });

  const [pickedFrom, setPickedFrom] = useState("");
  const [to, setTo] = useState("");
  const [off, setOff] = useState<string[]>([]);
  const [asked, setAsked] = useState<Asked | null>(null);
  // Saved and on its way back to Model defaults, with nothing left here to press.
  const [leaving, setLeaving] = useState(false);

  const models = choices?.models ?? [];
  const uses = choices?.uses ?? [];
  const inUse = models
    .map((model) => ({ model, uses: uses.filter((use) => use.modelId === model.modelId).length }))
    .filter((entry) => entry.uses > 0)
    .sort((a, b) => b.uses - a.uses)
    .map((entry) => entry.model);
  // Opens on the model that does the most. The one it's swapped for is always the person's own choice.
  // Once picked it stays picked, even if its last job moves away, so the page never turns to another model by itself.
  const old = pickedFrom ? models.find((model) => model.modelId === pickedFrom) : inUse[0];
  const swappable = !old || inUse.includes(old) ? inUse : [old, ...inUse];
  const nameOf = (use: Use) => use.kind === "agent" ? (use.name ?? "")
    : use.kind === "company" ? t("jobForCompany", { job: formatModelTag(use.useCase), company: use.name ?? "" })
    : formatModelTag(use.useCase);
  const rows = uses
    .filter((use) => use.modelId === old?.modelId)
    .sort((a, b) => KIND_ORDER[a.kind] - KIND_ORDER[b.kind] || jobOrder(a) - jobOrder(b) || nameOf(a).localeCompare(nameOf(b)));
  // Only a model that can do at least one of these jobs is worth offering.
  const offered = models.filter((model) => model.canReplace && rows.some((row) => row.canMoveTo.includes(model.modelId)));
  const next = offered.find((model) => model.modelId === to);

  const canMove = (use: Use) => !next || use.canMoveTo.includes(next.modelId);
  const ticked = rows.filter((use) => canMove(use) && !off.includes(use.id));
  const what = sayCount(count(ticked));
  const total = swapTotal(count(ticked));

  const oldPrice = formatModelPrices(old);
  const nextPrice = formatModelPrices(next);
  const name = (model: Model) => formatModelDisplayName(model);
  const nothing = old ? t("emptyNow", { model: name(old) }) : t("empty");
  const after = (use: Use) => {
    if (!next) return { words: "—", quiet: true };
    if (!canMove(use)) return { words: t("cannot"), quiet: true };
    return off.includes(use.id) ? { words: t("noChange"), quiet: true } : { words: name(next), quiet: false };
  };

  const pickFrom = (modelId: string) => {
    setPickedFrom(modelId);
    setOff([]);
  };
  const pickTo = (modelId: string) => {
    setTo(modelId);
    if (old) setPickedFrom(old.modelId);
  };

  const ask = () => {
    if (!old || !next) return;
    action.clearError();
    setAsked({
      fromModelId: old.modelId,
      toModelId: next.modelId,
      jobIds: ticked.filter((use) => use.kind !== "agent").map((use) => use.id as Id<"aiModelDefaults">),
      agentIds: ticked.filter((use) => use.kind === "agent").map((use) => use.id as Id<"agents">),
      title: t("askTitle", { what }),
      body: old.isOn
        ? t("askBody", { count: total, next: name(next), days: MODEL_SWAP_UNDO_DAYS })
        : t("askBodyOff", { count: total, next: name(next), old: name(old) }),
    });
  };

  const swap = async () => {
    if (!asked || leaving) return;
    const { fromModelId, toModelId, jobIds, agentIds } = asked;
    const outcome = await action.run(() => swapModel({ fromModelId, toModelId, jobIds, agentIds }), { suppressErrorToast: true });
    if (!outcome.ok) return;
    setLeaving(true);
    router.push(DEFAULTS_HREF);
  };

  return (
    <div className="flex h-full w-full flex-col gap-9 pb-12">
      <DetailHeader
        back={{ label: t("back"), href: DEFAULTS_HREF }}
        icon={<ArrowLeftRight className="h-6 w-6 text-brand" />}
        title={t("title")}
        description={t("description")}
      />

      <div className="flex flex-col gap-[22px]">
        <SectionBar number={1} icon={<Cpu />} title={t("modelsTitle")} description={t("modelsDescription")} />
        <div className="flex flex-wrap items-center gap-3">
          <Select aria-label={t("swap")} value={old?.modelId ?? ""} onChange={pickFrom} disabled={!choices}>
            {swappable.map((model) => <option key={model.modelId} value={model.modelId}>{name(model)}</option>)}
          </Select>
          <Select aria-label={t("for")} value={next?.modelId ?? ""} onChange={pickTo} disabled={!choices}>
            <option value="">{t("chooseModel")}</option>
            {offered.map((model) => <option key={model.modelId} value={model.modelId}>{name(model)}</option>)}
          </Select>
        </div>
        {old && next ? (
          <p className="text-[13px] text-secondary">
            {oldPrice.in === "—" || oldPrice.out === "—" ? t("newCost", { old: name(old), next: name(next), nextIn: nextPrice.in, nextOut: nextPrice.out })
              : oldPrice.in === nextPrice.in && oldPrice.out === nextPrice.out ? t("sameCost", { in: nextPrice.in, out: nextPrice.out })
              : t("costs", { old: name(old), oldIn: oldPrice.in, oldOut: oldPrice.out, next: name(next), nextIn: nextPrice.in, nextOut: nextPrice.out })}
          </p>
        ) : null}
      </div>

      <div className="flex flex-col gap-[22px]">
        <SectionBar number={2} icon={<ListChecks />} title={t("changesTitle")} description={old ? t("changesDescription", { model: name(old) }) : undefined} />
        <DataTable
          rows={choices ? rows : undefined}
          rowKey={(use) => use.id}
          empty={{ icon: <Cpu className="h-8 w-8 text-muted/30" />, label: nothing }}
          footer={{
            mode: "paged",
            page: 1,
            totalPages: 1,
            totalCount: rows.length,
            pageSize: Math.max(rows.length, 1),
            isLoading: !choices,
            onPageChange: () => {},
            labels: { empty: nothing, showing: () => sayCount(count(rows)) },
          }}
          columns={[
            {
              key: "tick",
              header: "",
              hiddenHeader: t("swap"),
              ...TICK_COLUMN,
              cell: (use) => (
                <TickCell
                  label={t("swapOne", { name: nameOf(use) })}
                  checked={canMove(use) && !off.includes(use.id)}
                  disabled={!canWriteHere || !canMove(use)}
                  onChange={(on) => setOff(on ? off.filter((id) => id !== use.id) : [...off, use.id])}
                />
              ),
            },
            { key: "name", header: t("columnUsedBy"), className: "w-[38%] min-w-[160px]", cell: (use) => use.kind === "agent"
              ? <RecordLinkCell href={`/admin/agents/${use.id}`} cut>{nameOf(use)}</RecordLinkCell>
              : <span className="block truncate text-[13px] text-foreground" title={nameOf(use)}>{nameOf(use)}</span> },
            { key: "type", header: t("columnType"), cell: (use) => <span className="text-[13px] text-secondary">{t(`type.${use.kind}`)}</span> },
            { key: "now", header: t("columnNow"), cell: () => <span className="whitespace-nowrap text-[13px] text-secondary">{old ? name(old) : ""}</span> },
            {
              key: "after",
              header: t("columnAfter"),
              cell: (use) => {
                const { words, quiet } = after(use);
                return <span className={`whitespace-nowrap text-[13px] ${quiet ? "text-muted" : "text-foreground"}`}>{words}</span>;
              },
            },
          ]}
        />
      </div>

      <div className="flex justify-end gap-2">
        <Button variant="outline" onClick={() => router.push(DEFAULTS_HREF)}>{t("cancel")}</Button>
        {canWriteHere ? (
          <Button variant="brand" disabled={!next || total === 0} onClick={ask}>
            {next && total > 0 ? t("swapWhat", { what }) : t("swap")}
          </Button>
        ) : null}
      </div>

      <ConfirmationModal
        isOpen={asked !== null}
        onClose={() => setAsked(null)}
        title={asked?.title ?? ""}
        size="sm"
        cancelLabel={t("cancel")}
        confirmLabel={t("confirm")}
        confirmVariant="brand"
        isSubmitting={action.isBusy() || leaving}
        onConfirm={swap}
        error={action.error}
      >
        <p>{asked?.body}</p>
      </ConfirmationModal>
    </div>
  );
}
