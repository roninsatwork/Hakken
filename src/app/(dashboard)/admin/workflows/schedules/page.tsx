"use client";

import { useQuery, useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import { lazy, Suspense, useState } from "react";
import type { Doc, Id } from "@/convex/_generated/dataModel";
import {
  Timer,
  Plus,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { DataTable, type DataTableColumn } from "@/src/ui/components/screens/DataTable";
import { TABLE_PAGE_SIZE } from "@/src/ui/components/screens/pagination";
import { WriteButton } from "@/src/ui/components/screens/AccessLevel";
import { TagLabel } from "@/src/ui/components/screens/TagLabel";
import { PageHeader } from "@/src/ui/components/screens/PageHeader";
import { Switch } from "@/src/ui/components/screens/SettingsCard";
import { buttonClasses } from "@/src/ui/components/screens/Button";
import { useAdminAction } from "@/src/hooks/useAdminAction";
import { useScheduleSummary } from "@/src/app/(dashboard)/admin/_lib/useScheduleSummary";

const loadScheduleDialogs = () => import("./ScheduleDialogs");
const ScheduleDialogs = lazy(() =>
  loadScheduleDialogs().then((module) => ({ default: module.ScheduleDialogs })),
);

type ScheduleRow = Doc<"schedules"> & {
  workflowName?: string;
  agentName?: string;
  targetName?: string;
};


export default function SchedulesPage() {
  const router = useRouter();
  const t = useTranslations('admin.workflows.schedules');
  const scheduleSummary = useScheduleSummary();
  const tCommon = useTranslations('common');

  const schedules = (useQuery(api.scheduler.getSchedules) || []) as ScheduleRow[];

  const toggleSchedule = useMutation(api.scheduler.toggleSchedule);
  const action = useAdminAction({ scope: "admin-workflow-schedules" });

  const [searchTerm, setSearchTerm] = useState("");
  const [messageModal, setMessageModal] = useState<{ title: string; body: string } | null>(null);
  const [dialogsActivated, setDialogsActivated] = useState(false);

  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = TABLE_PAGE_SIZE;

  const filteredSchedules = schedules.filter((s) =>
    (s.name || "").toLowerCase().includes(searchTerm.toLowerCase()) ||
    (s.workflowName || "").toLowerCase().includes(searchTerm.toLowerCase()) ||
    (s.agentName || "").toLowerCase().includes(searchTerm.toLowerCase()) ||
    (s.targetName || "").toLowerCase().includes(searchTerm.toLowerCase())
  );

  const totalItems = filteredSchedules.length;
  const totalPages = Math.ceil(totalItems / itemsPerPage) || 1;
  const paginatedSchedules = filteredSchedules.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

  const handleSearch = (v: string) => {
    setSearchTerm(v);
    setCurrentPage(1);
  };

  const handleOpenAdd = () => {
    router.push("/admin/workflows/schedules/new");
  };

  const activateDialogs = () => {
    void loadScheduleDialogs();
    setDialogsActivated(true);
  };

  const showMessage = (message: { title: string; body: string }) => {
    activateDialogs();
    setMessageModal(message);
  };



  const handleToggle = async (scheduleId: Id<"schedules">, current: boolean) => {
    const outcome = await action.run(() => toggleSchedule({ scheduleId, isActive: !current }), {
      key: `toggle:${scheduleId}`,
      suppressErrorToast: true,
      fallbackMessage: tCommon('errors.default'),
    });

    if (!outcome.ok && outcome.message) {
      showMessage({ title: t('modals.error.statusFailed'), body: outcome.message });
    }
  };


  const columns: DataTableColumn<ScheduleRow>[] = [
    {
      key: "details",
      header: t('table.details'),
      cell: (schedule) => (
        <div className="flex items-center gap-3">
          <div className="flex h-8 w-8 items-center justify-center border border-line text-foreground">
            <Timer className="w-4 h-4 text-brand" />
          </div>
          <div className="flex flex-col">
            <span className="font-medium text-[13px] text-foreground leading-tight">{schedule.name}</span>
          </div>
        </div>
      ),
    },
    {
      key: "workflow",
      header: t('table.workflow'),
      cell: (schedule) => (
        <div className="flex items-center gap-2">
          <span className="truncate text-[13px] text-foreground/80 font-medium">
            {schedule.targetName || schedule.workflowName || schedule.agentName}
          </span>
          <TagLabel className="shrink-0">{schedule.agentId ? 'Agent' : 'Workflow'}</TagLabel>
        </div>
      ),
    },
    {
      key: "interval",
      header: t('table.interval'),
      cell: (schedule) => (
        <TagLabel>{scheduleSummary(schedule.intervalStr)}</TagLabel>
      ),
    },
    {
      key: "status",
      header: t('table.status'),
      cell: (schedule) => (
        // The kit's switch, with its state in words beside it (it flips only itself, never the row's click).
        <span className="flex items-center gap-2">
          <Switch
            label={schedule.isActive ? t('status.armed') : t('status.paused')}
            checked={schedule.isActive}
            onChange={() => void handleToggle(schedule._id, schedule.isActive)}
          />
          <span aria-hidden="true" className="text-[12px] text-secondary">
            {schedule.isActive ? t('status.armed') : t('status.paused')}
          </span>
        </span>
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-5 h-full">
      <PageHeader
        divider
        icon={<Timer className="w-6 h-6 text-brand" />}
        title={t('title')}
        description={t('description')}
        action={
          <div className="flex items-center gap-3 w-full sm:w-auto mt-2 sm:mt-0">
            <WriteButton
              onClick={handleOpenAdd}
              className={buttonClasses("brand", "whitespace-nowrap")}
            >
              <Plus className="w-4 h-4" />
              <span>{t('newSchedule')}</span>
            </WriteButton>
          </div>
        }
      />

      <DataTable<ScheduleRow>
        rows={paginatedSchedules}
        rowKey={(schedule) => schedule._id}
        columns={columns}
        search={{ value: searchTerm, onChange: handleSearch, placeholder: t('searchPlaceholder') }}
        onRowClick={(schedule) => router.push(`/admin/workflows/schedules/${schedule._id}`)}
        className="flex-1"
        empty={{
          icon: <Timer className="w-8 h-8 text-muted/30" />,
          label: t('table.noSchedules'),
        }}
        footer={{
          mode: "paged",
          page: currentPage,
          totalPages,
          totalCount: totalItems,
          pageSize: itemsPerPage,
          isLoading: false,
          onPageChange: setCurrentPage,
          labels: { empty: t('table.noSchedules') },
        }}
      />
      {dialogsActivated ? (
        <Suspense fallback={null}>
          <ScheduleDialogs
            messageModal={messageModal}
            onCloseMessage={() => setMessageModal(null)}
          />
        </Suspense>
      ) : null}
    </div>
  );
}
