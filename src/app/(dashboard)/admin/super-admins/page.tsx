"use client";

import type { ClientInvite } from "@/convex/invites";
import { useQuery, useMutation, usePaginatedQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import dynamic from "next/dynamic";
import { useState } from "react";
import Image from "next/image";
import type { FormEvent } from "react";
import { 
  Users, 
  Plus, 
  Trash2,
  Edit2,
  Loader2,
  Mail
} from "lucide-react";
import {
  DirectoryInviteRoleLabel,
  DirectoryUserRoleLabel,
  useRoleWord,
} from "@/src/app/(dashboard)/_features/user-directory/DirectoryTableCells";
import Link from "next/link";
import type { Doc } from "@/convex/_generated/dataModel";
import { useRouter } from "next/navigation";
import { RowActions, RowIconButton } from "@/src/ui/components/screens/Table";
import { DataTable, type DataTableColumn } from "@/src/ui/components/screens/DataTable";
import { TABLE_PAGE_SIZE } from "@/src/ui/components/screens/pagination";
import { usePagedRows } from "@/src/hooks/usePagedRows";
import { PageHeader } from "@/src/ui/components/screens/PageHeader";
import { StatusLabel } from "@/src/ui/components/screens/StatusLabel";
import { buttonClasses } from "@/src/ui/components/screens/Button";
import { useAdminAction } from "@/src/hooks/useAdminAction";
import { useTranslations } from "next-intl";
import type { SuperAdminFormData } from "./SuperAdminDialogs";

const loadSuperAdminDialogs = () => import("./SuperAdminDialogs");
const SuperAdminDialogs = dynamic(
  () => loadSuperAdminDialogs().then((module) => module.SuperAdminDialogs),
);

/**
 * The directory lists two things in one table: people, and invitations nobody
 * has accepted yet. They read differently and only the person opens, so the row
 * carries which it is and each column decides what to draw.
 */
type DirectoryRow =
  | { kind: "invite"; invite: ClientInvite }
  | { kind: "user"; user: Doc<"users"> };

function buildDirectoryColumns(actions: {
  onEdit: (user: Doc<"users">) => void;
  onDelete: (user: Doc<"users">) => void;
  onRevoke: (invite: ClientInvite) => void;
  onPrepareDialogs: () => void;
  t: (key: string, values?: Record<string, string | number>) => string;
  roleWord: (role: string | undefined) => string;
}): DataTableColumn<DirectoryRow>[] {
  const { t, roleWord } = actions;
  return [
    {
      key: "administrator",
      header: t("columnAdmin"),
      cell: (row) =>
        row.kind === "invite" ? (
          <div className="flex items-center gap-3">
            {/* Where the picture will be once they sign in: square and dashed, as every shape in the new look. */}
            <div aria-hidden="true" className="flex h-8 w-8 items-center justify-center border border-dashed border-line-control">
              <Mail className="h-3.5 w-3.5 text-muted" />
            </div>
            <div>
              <span className="font-medium text-[13px] text-foreground/70 block leading-tight">
                {t("pendingInvitation")}
              </span>
              <span className="text-[12px] text-secondary">{row.invite.email}</span>
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-3">
            <Image
              src={
                row.user.image ||
                `https://api.dicebear.com/7.x/notionists/svg?seed=${row.user.name ?? row.user.email ?? row.user._id}`
              }
              alt={row.user.name ?? row.user.email ?? "Super admin"}
              width={32}
              height={32}
              unoptimized
              className="h-8 w-8 border border-line"
            />
            <div>
              <span className="font-medium text-[13px] text-foreground group-hover:text-brand transition-colors block leading-tight">
                {row.user.name}
              </span>
              <span className="text-[12px] text-secondary">{row.user.email}</span>
            </div>
          </div>
        ),
    },
    {
      key: "joined",
      header: t("columnJoined"),
      cell: (row) =>
        row.kind === "invite" ? (
          <DirectoryInviteRoleLabel>{t("pendingRole", { role: roleWord(row.invite.role) })}</DirectoryInviteRoleLabel>
        ) : (
          <DirectoryUserRoleLabel isAdmin={row.user.role === "ADMIN" || row.user.role === "SUPER_ADMIN"} label={roleWord(row.user.role)} />
        ),
    },
    {
      key: "actions",
      header: t("columnActions"),
      align: "right",
      cell: (row) =>
        row.kind === "invite" ? (
          <RowActions>
            <StatusLabel tone="neutral" icon="waiting" className="mr-2">
              {t("awaitingLogin")}
            </StatusLabel>
            <span onPointerEnter={actions.onPrepareDialogs} onFocus={actions.onPrepareDialogs}>
              <RowIconButton
                label={t("revokeInvitation")}
                tone="danger"
                onClick={() => actions.onRevoke(row.invite)}
              >
                <Trash2 className="w-4 h-4" />
              </RowIconButton>
            </span>
          </RowActions>
        ) : (
          <RowActions>
            <span onPointerEnter={actions.onPrepareDialogs} onFocus={actions.onPrepareDialogs}>
              <RowIconButton label={t("editAdmin")} onClick={() => actions.onEdit(row.user)}>
                <Edit2 className="w-4 h-4" />
              </RowIconButton>
            </span>
            <span onPointerEnter={actions.onPrepareDialogs} onFocus={actions.onPrepareDialogs}>
              <RowIconButton
                label={t("deleteAdmin")}
                tone="danger"
                onClick={() => actions.onDelete(row.user)}
              >
                <Trash2 className="w-4 h-4" />
              </RowIconButton>
            </span>
          </RowActions>
        ),
    },
  ];
}


export default function ManageSuperAdminsPage() {
  const t = useTranslations("admin.superAdmins");
  const roleWord = useRoleWord();
  const action = useAdminAction({ scope: "admin-super-admins" });
  const router = useRouter();
  const currentUser = useQuery(api.users.getMe);
  const isSuperAdmin = currentUser?.role === "SUPER_ADMIN";
  
  const { results: paginatedUsers, status, loadMore } = usePaginatedQuery(
    api.users.getSuperAdmins,
    isSuperAdmin ? {} : "skip",
    { initialNumItems: TABLE_PAGE_SIZE }
  );

  const pendingInvites = useQuery(api.invites.getPendingInvites, isSuperAdmin ? {} : "skip") || [];
  const deleteUser = useMutation(api.users.deleteUser);
  const revokeInvite = useMutation(api.invites.revokeInvite);
  const updateUser = useMutation(api.users.updateUser);

  const [searchTerm, setSearchTerm] = useState("");
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<Doc<"users"> | null>(null);
  const [deletingUser, setDeletingUser] = useState<Doc<"users"> | null>(null);
  const [deletingInvite, setDeletingInvite] = useState<ClientInvite | null>(null);
  const [dialogsRequested, setDialogsRequested] = useState(false);

  const [formData, setFormData] = useState<SuperAdminFormData>({ name: "", email: "", role: "SUPER_ADMIN", image: "" });
  const [submitError, setSubmitError] = useState("");
  const isSubmitting = action.isBusy();

  const filteredUsers = paginatedUsers.filter((u) =>
    (u.name || "").toLowerCase().includes(searchTerm.toLowerCase()) ||
    (u.email || "").toLowerCase().includes(searchTerm.toLowerCase())
  );

  const filteredInvites = pendingInvites.filter((inv) =>
    inv.role === "SUPER_ADMIN" &&
    (inv.email || "").toLowerCase().includes(searchTerm.toLowerCase())
  );

  const handleSearch = (v: string) => {
    setSearchTerm(v);
  };

  // Invitations first, then people — the order the hand-written table had.
  const directoryRows: DirectoryRow[] = [
    ...filteredInvites.map((invite) => ({ kind: "invite" as const, invite })),
    ...filteredUsers.map((user) => ({ kind: "user" as const, user })),
  ];

  // Undefined while the first page is still coming, so the table shows a
  // spinner. The hand-written table had no such distinction and told the reader
  // "no users found" during every load, which is a different and wrong claim.
  const isLoadingFirstPage = status === "LoadingFirstPage";

  const paged = usePagedRows(directoryRows, {
    canLoadMore: status === "CanLoadMore",
    loadMore,
    resetKey: searchTerm,
  });

  if (currentUser === undefined) {
    return (
      <div className="flex items-center justify-center min-h-[50vh]">
        <Loader2 className="w-6 h-6 animate-spin text-muted" />
      </div>
    );
  }

  if (!isSuperAdmin) {
    return <div className="p-8 text-secondary">{t("unauthorized")}</div>;
  }

  const prepareSuperAdminDialogs = () => {
    setDialogsRequested(true);
    void loadSuperAdminDialogs();
  };

  const handleOpenEdit = (user: Doc<"users">) => {
    prepareSuperAdminDialogs();
    setFormData({ name: user.name ?? "", email: user.email ?? "", role: "SUPER_ADMIN", image: user.image || "" });
    setEditingUser(user);
    setSubmitError("");
    setIsAddModalOpen(true);
  };

  const handleOpenDelete = (user: Doc<"users">) => {
    prepareSuperAdminDialogs();
    setDeletingUser(user);
  };

  const handleOpenRevoke = (invite: ClientInvite) => {
    prepareSuperAdminDialogs();
    setDeletingInvite(invite);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    setSubmitError("");
    const outcome = await action.run(
      () => updateUser({ id: editingUser._id, ...formData, role: "SUPER_ADMIN", companyId: undefined }),
      { suppressErrorToast: true, fallbackMessage: t("opFailed") }
    );
    if (outcome.ok) setIsAddModalOpen(false);
    else setSubmitError(outcome.message);
  };

  const confirmDelete = async () => {
    if (!deletingUser) return;
    setSubmitError("");
    const outcome = await action.run(() => deleteUser({ id: deletingUser._id }), {
      suppressErrorToast: true,
      fallbackMessage: t("deleteFailed"),
    });
    if (outcome.ok) setDeletingUser(null);
    else setSubmitError(outcome.message);
  };

  const confirmRevoke = async () => {
    if (!deletingInvite) return;
    setSubmitError("");
    const outcome = await action.run(() => revokeInvite({ id: deletingInvite._id }), {
      suppressErrorToast: true,
      fallbackMessage: t("revokeFailed"),
    });
    if (outcome.ok) setDeletingInvite(null);
    else setSubmitError(outcome.message);
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Header Section */}
      <PageHeader
        divider
        icon={<Users className="w-6 h-6 text-brand" />}
        title={t("title")}
        description={t("subtitle")}
        action={
          <Link
            href="/admin/super-admins/invite"
            className={buttonClasses("brand")}
          >
            <Plus className="w-4 h-4" />
            <span>{t("inviteUser")}</span>
          </Link>
        }
      />

      <DataTable<DirectoryRow>
        rows={isLoadingFirstPage ? undefined : paged.pageRows}
        rowKey={(row) => (row.kind === "invite" ? `inv-${row.invite._id}` : `user-${row.user._id}`)}
        columns={buildDirectoryColumns({
          onEdit: handleOpenEdit,
          onDelete: handleOpenDelete,
          onRevoke: handleOpenRevoke,
          onPrepareDialogs: prepareSuperAdminDialogs,
          t,
          roleWord,
        })}
        search={{
          value: searchTerm,
          onChange: handleSearch,
          placeholder: t("searchPlaceholder"),
        }}
        onRowClick={(row) => {
          if (row.kind === "user") router.push(`/admin/users/${row.user._id}`);
        }}
        rowClickable={(row) => row.kind === "user"}
        rowClassName={(row) =>
          row.kind === "invite" ? "opacity-80" : ""
        }
        empty={{
          icon: <Users className="w-8 h-8 text-muted/30" />,
          label: t("empty"),
        }}
        footer={{
          mode: "paged",
          page: paged.page,
          totalPages: paged.totalPages,
          totalCount: paged.loadedCount,
          pageSize: paged.pageSize,
          isLoading: status === "LoadingMore",
          onPageChange: paged.goToPage,
          // Short, because the empty row above already says it in full — the
          // reference screens keep the footer to a count, not a sentence.
          labels: { empty: t("footerEmpty") },
        }}
      />
      {dialogsRequested && (
        <SuperAdminDialogs
          isEditOpen={isAddModalOpen}
          editingUser={editingUser}
          deletingUser={deletingUser}
          deletingInvite={deletingInvite}
          formData={formData}
          setFormData={setFormData}
          isSubmitting={isSubmitting}
          submitError={submitError}
          onSubmit={handleSubmit}
          onCloseEdit={() => setIsAddModalOpen(false)}
          onCloseDelete={() => {
            setDeletingUser(null);
            setSubmitError("");
          }}
          onCloseRevoke={() => {
            setDeletingInvite(null);
            setSubmitError("");
          }}
          onConfirmDelete={confirmDelete}
          onConfirmRevoke={confirmRevoke}
        />
      )}
    </div>
  );
}
