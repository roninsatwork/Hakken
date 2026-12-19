"use client";

import { useState } from "react";
import { useAdminAction } from "@/src/hooks/useAdminAction";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, usePaginatedQuery } from "convex/react";
import { Plus, Wrench } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { buttonClasses } from "@/src/ui/components/screens/Button";
import { ControlsBox } from "@/src/ui/components/screens/ControlsBox";
import { Notice } from "@/src/ui/components/screens/Notice";
import { StatusLabel } from "@/src/ui/components/screens/StatusLabel";
import { PageHeader } from "@/src/ui/components/screens/PageHeader";
import { SearchBar } from "@/src/ui/components/screens/Table";
import { DataTable } from "@/src/ui/components/screens/DataTable";
import { Select } from "@/src/ui/components/screens/Select";
import { CUT_COLUMN, RecordLinkCell } from "@/src/app/(dashboard)/app/sites/_components/SiteCells";
import { WriteButton } from "@/src/ui/components/screens/AccessLevel";
import { TABLE_PAGE_SIZE } from "@/src/ui/components/screens/pagination";
import { useSystemSettings } from "@/src/context/SystemSettingsContext";
import { useTranslations } from "next-intl";

// Catalogue keys, relative to `admin.aiTools.shelf` — the screen says the words.
const ROLE_LABEL_KEYS: Record<string, string> = {
  SUPER_ADMIN: "roles.superAdmin",
  ADMIN: "roles.admins",
  USER: "roles.anyone",
};

const EFFECT_LABEL_KEYS: Record<string, string> = {
  READ: "effects.read",
  WRITE: "effects.write",
  DESTRUCTIVE: "effects.destructive",
  EXTERNAL: "effects.external",
};

/**
 * The tool shelf (Anthony's choice of direction B, 2026-08-16).
 *
 * This screen used to be two long flat lists: connectors above, abilities
 * below, in two different vocabularies, with nothing saying which ability
 * came from which connection or what state anything was in. Now one shelf
 * on the left sorts everything by kind, and each kind shows its connections
 * — the inbox, the phone line — above the abilities they give an agent.
 */

type Group = { key: string; labelKey: string; blurbKey: string };

const GROUPS: Group[] = [
  { key: "EMAIL", labelKey: "groups.email", blurbKey: "groups.emailBlurb" },
  { key: "VOICE", labelKey: "groups.phone", blurbKey: "groups.phoneBlurb" },
  { key: "KNOWLEDGE", labelKey: "groups.knowledge", blurbKey: "groups.knowledgeBlurb" },
  { key: "PROFILE", labelKey: "groups.companyRecords", blurbKey: "groups.companyRecordsBlurb" },
  { key: "WORKFLOW", labelKey: "groups.work", blurbKey: "groups.workBlurb" },
  { key: "HTTP", labelKey: "groups.otherSystems", blurbKey: "groups.otherSystemsBlurb" },
  { key: "CUSTOM", labelKey: "groups.builtByYou", blurbKey: "groups.builtByYouBlurb" },
];

export default function ToolsPage() {
  const t = useTranslations("admin.aiTools.shelf");
  const { platformName } = useSystemSettings();
  const router = useRouter();
  const installConnector = useMutation(api.aiTools.installConnector);
  const marketplace = useQuery(api.aiTools.getConnectorMarketplace);

  const [group, setGroup] = useState<string>("EMAIL");
  const [searchTerm, setSearchTerm] = useState("");
  const [addingKey, setAddingKey] = useState<string | null>(null);
  const action = useAdminAction({ scope: "admin-ai-tools" });
  const [error, setError] = useState("");

  // Searching looks across every group — a name you half-remember should not
  // need you to guess which shelf it sits on.
  const term = searchTerm.trim();
  const { results: tools, status, loadMore } = usePaginatedQuery(
    api.aiTools.getPaginatedTools,
    { ...(term ? { searchTerm: term } : {}), ...(term ? {} : { category: group }) },
    { initialNumItems: TABLE_PAGE_SIZE },
  );

  const connections = (marketplace ?? []).filter((entry) =>
    term ? true : entry.category === group
  );
  const activeGroup = GROUPS.find((entry) => entry.key === group) ?? GROUPS[0];

  const handleAddConnector = async (key: string) => {
    if (addingKey) return;
    setAddingKey(key);
    setError("");
    const outcome = await action.run(() => installConnector({ key }), {
      key: `add:${key}`,
      suppressErrorToast: true,
      fallbackMessage: t("addFailed"),
    });
    if (!outcome.ok && outcome.message) setError(outcome.message);
    setAddingKey(null);
  };

  const describeConnection = (entry: (typeof connections)[number]) => {
    // A state is an icon and words (StatusLabel), never a coloured chip.
    if (!entry.installation) return { label: t("states.notAdded"), tone: "neutral" as const };
    if (entry.installation.authConnectionStatus === "ERROR") {
      return { label: t("states.needsAttention"), tone: "warning" as const };
    }
    if (!entry.installation.isActive) {
      return { label: t("states.switchedOff"), tone: "neutral" as const };
    }
    if (entry.installation.authConnectionStatus === "NOT_CONNECTED") {
      return { label: t("states.needsSetup"), tone: "warning" as const };
    }
    return { label: t("states.working"), tone: "success" as const };
  };

  return (
    <div className="flex w-full flex-col gap-6 pb-12">
      <PageHeader
        icon={<Wrench className="h-6 w-6 text-brand" />}
        title={t("headerTitle")}
        description={t("headerDescription")}
        action={
          <Link
            href="/admin/ai/tools/new"
            className={buttonClasses("brand")}
          >
            <Plus className="h-4 w-4" />
            {t("buildTool")}
          </Link>
        }
      />

      {error ? (
        <Notice tone="warning">{error}</Notice>
      ) : null}

      <div className="flex flex-col gap-5">
        <div className="flex flex-col gap-5">
          {/* The group is a drop-down beside the search: it shows one group at a time, so it's a picker, not a side menu
              of buttons with counts (AGENTS.md: no view switches, no count in a filter). */}
          <ControlsBox
            search={<SearchBar value={searchTerm} onChange={setSearchTerm} placeholder={t("searchPlaceholder")} />}
          >
              <Select
                aria-label={t("groupLabel")}
                value={group}
                onChange={(next) => {
                  setSearchTerm("");
                  setGroup(String(next));
                }}
                chip={{ label: t("groupLabel"), choice: t(activeGroup.labelKey) }}
              >
                {GROUPS.map((entry) => (
                  <option key={entry.key} value={entry.key}>{t(entry.labelKey)}</option>
                ))}
              </Select>
          </ControlsBox>

          {!term && (
            <p className="text-[13px] text-secondary">{t(activeGroup.blurbKey, { platformName })}</p>
          )}

          {/* The connections in this group: things in the real world, each
              saying plainly whether it is working. */}
          {connections.length > 0 && (
            <div className="flex flex-col divide-y divide-line-faint border border-line">
              {connections.map((entry) => {
                const state = describeConnection(entry);
                return (
                  <div
                    key={entry.key}
                    className="flex flex-wrap items-center gap-3 px-4 py-3"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-[14px] font-semibold text-foreground">{entry.name}</p>
                      <p className="text-[12.5px] text-secondary line-clamp-2">{entry.description}</p>
                    </div>
                    <StatusLabel tone={state.tone} className="shrink-0">
                      {state.label}
                    </StatusLabel>
                    {entry.installation ? (
                      <Link
                        href={`/admin/ai/tools/connectors/${entry.installation._id}`}
                        className={buttonClasses("quiet", "shrink-0")}
                      >
                        {t("settings")}
                      </Link>
                    ) : (
                      <WriteButton
                        onClick={() => void handleAddConnector(entry.key)}
                        disabled={addingKey === entry.key}
                        className={buttonClasses("quiet", "shrink-0")}
                      >
                        {addingKey === entry.key ? t("adding") : t("add")}
                      </WriteButton>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* The abilities themselves. Each row opens the tool's own page, where it's edited and deleted (the row rule). */}
          <DataTable
            rows={status === "LoadingFirstPage" ? undefined : tools}
            rowKey={(tool) => tool._id}
            onRowClick={(tool) => router.push(`/admin/ai/tools/${tool._id}`)}
            empty={{ icon: <Wrench className="h-5 w-5" />, label: term ? t("noMatch") : t("emptyGroup") }}
            columns={[
              {
                key: "name",
                header: t("columns.tool"),
                className: `min-w-[160px] ${CUT_COLUMN.first}`,
                cell: (tool) => (
                  <RecordLinkCell href={`/admin/ai/tools/${tool._id}`} cut className="text-[13px] font-medium text-foreground">
                    {tool.name}
                  </RecordLinkCell>
                ),
              },
              {
                key: "effect",
                header: t("columns.effect"),
                cell: (tool) => (EFFECT_LABEL_KEYS[tool.sideEffectLevel ?? "READ"] ? t(EFFECT_LABEL_KEYS[tool.sideEffectLevel ?? "READ"]) : tool.sideEffectLevel),
              },
              {
                key: "who",
                header: t("columns.who"),
                cell: (tool) => (ROLE_LABEL_KEYS[tool.requiredRole] ? t(ROLE_LABEL_KEYS[tool.requiredRole]) : tool.requiredRole),
              },
              {
                key: "on",
                header: t("columns.state"),
                cell: (tool) => (
                  <StatusLabel tone={tool.isActive === false ? "neutral" : "success"}>{tool.isActive === false ? t("off") : t("on")}</StatusLabel>
                ),
              },
            ]}
            footer={{
              mode: "loadMore",
              visibleCount: tools.length,
              canLoadMore: status === "CanLoadMore",
              isLoading: status === "LoadingMore",
              onLoadMore: () => loadMore(TABLE_PAGE_SIZE),
              labels: { loadMore: t("showMore") },
            }}
          />
        </div>
      </div>

    </div>
  );
}
