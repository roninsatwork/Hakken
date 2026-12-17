"use client";

import type { ClientInvite } from "@/convex/invites";
import { useQuery, useMutation, usePaginatedQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { useState } from "react";
import Image from "next/image";
import { Users, Plus, Trash2, Edit2, RefreshCw, MailPlus } from "lucide-react";
import {
  DirectoryInviteRoleLabel,
  DirectoryUserRoleLabel,
  useRoleWord,
} from "@/src/app/(dashboard)/_features/user-directory/DirectoryTableCells";
import HakkenModal from "@/src/ui/components/feedback/HakkenModal";
import { Button, buttonClasses } from "@/src/ui/components/screens/Button";
import { Select } from "@/src/ui/components/screens/Select";
import { Notice } from "@/src/ui/components/screens/Notice";
import { FieldHint, FieldLabel } from "@/src/ui/components/screens/SettingsCard";
import Link from "next/link";
import type { Doc, Id } from "@/convex/_generated/dataModel";
import { useParams, useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { ModalField, ModalFormField } from "@/src/ui/components/screens/ModalForm";
import { RowActions, RowIconButton, SearchBar } from "@/src/ui/components/screens/Table";
import { DataTable } from "@/src/ui/components/screens/DataTable";
import { usePagedRows } from "@/src/hooks/usePagedRows";
import { TABLE_PAGE_SIZE } from "@/src/ui/components/screens/pagination";
import { formatDate } from "@/src/lib/dates";
import { ConfirmationModal } from "@/src/ui/components/screens/ConfirmationModal";
import { ASSIGNABLE_ROLES, ROLE_DESCRIPTION_KEYS, ROLE_LABEL_KEYS, type UserRole } from "@/src/lib/userRoles";
import { WriteButton } from "@/src/ui/components/screens/AccessLevel";
import { PageHeader } from "@/src/ui/components/screens/PageHeader";
import { useAdminAction } from "@/src/hooks/useAdminAction";

type CompanyUser = Doc<"users">;
type PendingInvite = ClientInvite;

type UserFormData = {
  name: string;
  email: string;
  role: UserRole;
  image: string;
  companyId: string;
};


export default function CompanyUsersPage() {
  const t = useTranslations('companyUsers');
  const tUsers = useTranslations('admin.users');
  const roleWord = useRoleWord();
  const action = useAdminAction({ scope: "admin-company-users" });
  const params = useParams();
  const router = useRouter();
  const companyId = params.id as Id<"companies">;

  const currentUser = useQuery(api.users.getMe);
  const isSuperAdmin = currentUser?.role === "SUPER_ADMIN";

  const { results: paginatedUsers, status, loadMore } = usePaginatedQuery(
    api.users.getUsersByCompany,
    { companyId },
    { initialNumItems: TABLE_PAGE_SIZE }
  );

  const pendingInvites = useQuery(api.invites.getInvitesByCompany, { companyId }) || [];
  const deleteUser = useMutation(api.users.deleteUser);
  const revokeInvite = useMutation(api.invites.revokeInvite);
  const addUser = useMutation(api.users.addUser);
  const updateUser = useMutation(api.users.updateUser);

  const assignSuperAdmin = useMutation(api.users.assignSuperAdminToCompany);
  const detachSuperAdmin = useMutation(api.users.detachSuperAdminFromCompany);

  const [searchTerm, setSearchTerm] = useState("");
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isAssignModalOpen, setIsAssignModalOpen] = useState(false);
  const [selectedAdminId, setSelectedAdminId] = useState("");
  const [editingUser, setEditingUser] = useState<CompanyUser | null>(null);
  const [deletingUser, setDeletingUser] = useState<CompanyUser | null>(null);
  const [detachingAdmin, setDetachingAdmin] = useState<CompanyUser | null>(null);
  const [deletingInvite, setDeletingInvite] = useState<PendingInvite | null>(null);

  const unassignedSuperAdmins = useQuery(
    api.users.getUnassignedSuperAdmins,
    isSuperAdmin && isAssignModalOpen ? { companyId } : "skip"
  ) || [];

  const [formData, setFormData] = useState<UserFormData>({ name: "", email: "", role: "USER", image: "", companyId: "" });
  const [submitError, setSubmitError] = useState("");
  const isSubmitting = action.isBusy();

  const handleAssignSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAdminId) return;
    setSubmitError("");
    const outcome = await action.run(
      () => assignSuperAdmin({ userId: selectedAdminId as Id<"users">, companyId }),
      { suppressErrorToast: true, fallbackMessage: t("assignAdminFailed") }
    );
    if (outcome.ok) {
      setIsAssignModalOpen(false);
      setSelectedAdminId("");
    } else {
      setSubmitError(outcome.message);
    }
  };

  const confirmDetach = async () => {
    if (!detachingAdmin) return;
    setSubmitError("");
    const outcome = await action.run(() => detachSuperAdmin({ userId: detachingAdmin._id }), {
      suppressErrorToast: true,
      fallbackMessage: t("detachAdminFailed"),
    });
    if (outcome.ok) setDetachingAdmin(null);
    else setSubmitError(outcome.message);
  };

  const filteredUsers = paginatedUsers.filter((u) =>
    (u.name || "").toLowerCase().includes(searchTerm.toLowerCase()) ||
    (u.email || "").toLowerCase().includes(searchTerm.toLowerCase())
  );

  const filteredInvites = pendingInvites.filter((inv) =>
    (inv.email || "").toLowerCase().includes(searchTerm.toLowerCase())
  );

  const handleSearch = (v: string) => {
    setSearchTerm(v);
  };

  // Invitations and people share one table, so they share one page count.
  // Paged together, then split again for rendering — the footer must report the
  // table, not one half of it.
  const directoryRows = [
    ...filteredInvites.map((invite) => ({ kind: "invite" as const, invite })),
    ...filteredUsers.map((user) => ({ kind: "user" as const, user })),
  ];

  const paged = usePagedRows(directoryRows, {
    canLoadMore: status === "CanLoadMore",
    loadMore,
    resetKey: searchTerm,
  });


  const handleOpenEdit = (user: CompanyUser) => {
    setFormData({ name: user.name || "", email: user.email || "", role: user.role || "USER", image: user.image || "", companyId: user.companyId || "" });
    setEditingUser(user);
    setSubmitError("");
    setIsAddModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError("");
    const payload = {
      ...formData,
      role: formData.role,
      companyId
    };
    const outcome = await action.run(
      () => (editingUser ? updateUser({ id: editingUser._id, ...payload }) : addUser(payload)),
      { suppressErrorToast: true, fallbackMessage: t("saveUserFailed") }
    );
    if (outcome.ok) setIsAddModalOpen(false);
    else setSubmitError(outcome.message);
  };

  const confirmDelete = async () => {
    if (!deletingUser) return;
    setSubmitError("");
    const outcome = await action.run(() => deleteUser({ id: deletingUser._id }), {
      suppressErrorToast: true,
      fallbackMessage: t("deleteUserFailed"),
    });
    if (outcome.ok) setDeletingUser(null);
    else setSubmitError(outcome.message);
  };

  const confirmRevoke = async () => {
    if (!deletingInvite) return;
    setSubmitError("");
    const outcome = await action.run(() => revokeInvite({ id: deletingInvite._id }), {
      suppressErrorToast: true,
      fallbackMessage: t("revokeInviteFailed"),
    });
    if (outcome.ok) setDeletingInvite(null);
    else setSubmitError(outcome.message);
  };

  return (
    <div className="flex flex-col gap-5">
      <header>
      <PageHeader
        icon={<Users className="w-6 h-6 text-brand" />}
        title={t("title")}
        description={t("description")}
        action={
          <div className="flex items-center gap-2">
            {isSuperAdmin && (
              <Button
                variant="quiet"
                onClick={() => { setSubmitError(""); setIsAssignModalOpen(true); }}
                className={buttonClasses("outline")}
              >
                <Plus className="w-4 h-4" />
                <span>{t("addSystemAdmin")}</span>
              </Button>
            )}
            <Link
              href={`/admin/companies/${companyId}/directory/invites`}
              className={buttonClasses("brand")}
            >
              <Plus className="w-4 h-4" />
              <span>{t("inviteUser")}</span>
            </Link>
          </div>
        }
      />
      </header>

      <SearchBar value={searchTerm} onChange={handleSearch} placeholder={t("searchPlaceholder")} />

      {/* Users Table */}
      <DataTable
        rows={status === "LoadingFirstPage" ? undefined : paged.pageRows}
        rowKey={(row) => (row.kind === "invite" ? `inv-${row.invite._id}` : `user-${row.user._id}`)}
        /* A pending invitation is not a person yet. */
        rowClassName={(row) => (row.kind === "invite" ? "opacity-80" : "")}
        /* Only a person's row opens; an invitation has nothing to open. */
        rowClickable={(row) => row.kind === "user"}
        onRowClick={(row) => {
          if (row.kind === "user") router.push(`/admin/users/${row.user._id}`);
        }}
        empty={{
          icon: <Users className="w-8 h-8 text-muted/30" />,
          label: t("table.noMatch"),
        }}
        footer={{
          mode: "paged",
          page: paged.page,
          totalPages: paged.totalPages,
          totalCount: paged.loadedCount,
          pageSize: paged.pageSize,
          isLoading: status === "LoadingMore" || status === "LoadingFirstPage",
          onPageChange: paged.goToPage,
          labels: { empty: t('table.empty') },
        }}
        columns={[
          {
            key: "user",
            header: t("table.user"),
            cell: (row) =>
              row.kind === "invite" ? (
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 border border-dashed border-line-control flex items-center justify-center">
                    <MailPlus className="w-3.5 h-3.5 text-muted" aria-hidden="true" />
                  </div>
                  <div>
                    <span className="font-medium text-[13px] text-foreground/70 block leading-tight">
                      {t("table.pendingInvite")}
                    </span>
                    <span className="text-[12px] text-secondary">{row.invite.email}</span>
                  </div>
                </div>
              ) : (
                <div className="flex items-center gap-3">
                  <Image
                    src={row.user.image || `https://api.dicebear.com/7.x/notionists/svg?seed=${row.user.name}`}
                    alt={row.user.name || t("table.avatarAlt")}
                    width={32}
                    height={32}
                    unoptimized
                    className="w-8 h-8 border border-line"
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
            key: "role",
            header: t("table.role"),
            cell: (row) =>
              row.kind === "invite" ? (
                <DirectoryInviteRoleLabel>{tUsers('table.pending')} · {roleWord(row.invite.role)}</DirectoryInviteRoleLabel>
              ) : (
                <DirectoryUserRoleLabel isAdmin={row.user.role === 'ADMIN' || row.user.role === 'SUPER_ADMIN'} label={roleWord(row.user.role)} />
              ),
          },
          {
            key: "joined",
            header: t("table.joined"),
            cell: (row) => (
              <span className="text-[12px] text-secondary">
                {row.kind === "invite" ? formatDate(row.invite.invitedAt) : formatDate(row.user.createdAt)}
              </span>
            ),
          },
          {
            key: "actions",
            header: t("table.actions"),
            align: "right",
            cell: (row) =>
              row.kind === "invite" ? (
                <RowActions>
                  <span className="text-[12px] text-muted mr-2">
                    {t("table.awaitingSignIn")}
                  </span>
                  <RowIconButton onClick={() => setDeletingInvite(row.invite)} tone="danger" label={t("revokeInvitation")}>
                    <Trash2 className="w-4 h-4" />
                  </RowIconButton>
                </RowActions>
              ) : (
                <RowActions>
                  {(row.user.role !== "SUPER_ADMIN" || isSuperAdmin) && (
                    <RowIconButton onClick={() => handleOpenEdit(row.user)} label={t("editUser")}>
                      <Edit2 className="w-4 h-4" />
                    </RowIconButton>
                  )}
                  {row.user.role === "SUPER_ADMIN" ? (
                    isSuperAdmin && (
                      <RowIconButton onClick={() => setDetachingAdmin(row.user)} label={t("detachSystemAdmin")}>
                        <RefreshCw className="w-4 h-4" />
                      </RowIconButton>
                    )
                  ) : (
                    <RowIconButton onClick={() => setDeletingUser(row.user)} tone="danger" label={t("deleteUser")}>
                      <Trash2 className="w-4 h-4" />
                    </RowIconButton>
                  )}
                </RowActions>
              ),
          },
        ]}
      />

      {/* Add/Edit Modal */}
      <HakkenModal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        title={editingUser ? t("editUser") : t("inviteUser")}
      >
        <div className="flex flex-col gap-3 mb-6">
           <p className="text-secondary text-[14px]">{editingUser ? t("editIntro") : t("inviteIntro")}</p>
           {submitError && <Notice tone="problem">{submitError}</Notice>}
        </div>
        <form onSubmit={handleSubmit} className="flex flex-col gap-5">
          {editingUser ? (
            <div className="flex flex-col gap-3 border-y border-line py-3.5 mb-2">
              <div className="flex flex-col gap-1">
                <FieldLabel>{t("userLabel")}</FieldLabel>
                <span className="text-[14px] text-foreground font-medium">{editingUser.name}</span>
                <span className="text-[13px] text-secondary">{editingUser.email}</span>
              </div>
            </div>
          ) : (
            <>
              <ModalField
                label={t("fullName")}
                type="text"
                required
                value={formData.name}
                onChange={e => setFormData({...formData, name: e.target.value})}
                placeholder={t("namePlaceholder")}
              />

              <ModalField
                label={t("emailAddress")}
                type="email"
                required
                value={formData.email}
                onChange={e => setFormData({...formData, email: e.target.value})}
                placeholder={t("emailPlaceholder")}
              />
            </>
          )}

          <ModalFormField label={t("roleLabel")} htmlFor="company-user-role">
            <Select
              id="company-user-role"
              className="w-full"
              value={formData.role}
              onChange={(value) => setFormData({...formData, role: value as UserRole})}
            >
              {ASSIGNABLE_ROLES
                .filter(role => role !== "SUPER_ADMIN")
                .map(role => (
                  <option key={role} value={role}>{t(`roles.${ROLE_LABEL_KEYS[role]}`)}</option>
                ))}
            </Select>
            <FieldHint>
              {t(`roles.${ROLE_DESCRIPTION_KEYS[formData.role]}`)}
            </FieldHint>
          </ModalFormField>

          {!editingUser && (
            <ModalField
              label={t("avatarLabel")}
              type="url"
              value={formData.image}
              onChange={e => setFormData({...formData, image: e.target.value})}
              placeholder="https://example.com/avatar.jpg"
            >
              <FieldHint>{t("avatarHint")}</FieldHint>
            </ModalField>
          )}

          <div className="flex justify-end gap-4 mt-6 pt-6 border-t border-line">
            <Button
              variant="ghost"
              onClick={() => setIsAddModalOpen(false)}
            >
              {t("cancel")}
            </Button>
            <WriteButton

              type="submit"
              disabled={isSubmitting}
              className={buttonClasses("brand")}
            >
              {isSubmitting ? t("saving") : (editingUser ? t("updateUser") : t("sendInvite"))}
            </WriteButton>
          </div>
        </form>
      </HakkenModal>

      <ConfirmationModal
        isOpen={!!deletingUser}
        onClose={() => { setDeletingUser(null); setSubmitError(""); }}
        title={t("deleteUser")}
        cancelLabel={t("cancel")}
        confirmLabel={isSubmitting ? t("deleting") : t("deleteUser")}
        isSubmitting={isSubmitting}
        onConfirm={confirmDelete}
        error={submitError}
      >
        {t.rich("deleteConfirm", {
          name: deletingUser?.name ?? "",
          strong: (chunks) => <strong className="text-foreground font-semibold">{chunks}</strong>,
        })}
      </ConfirmationModal>

      {/* Revoke Invitation Modal */}
      <ConfirmationModal
        isOpen={!!deletingInvite}
        onClose={() => { setDeletingInvite(null); setSubmitError(""); }}
        title={t("revokeInvitation")}
        cancelLabel={t("cancel")}
        confirmLabel={isSubmitting ? t("revoking") : t("revokeInvitation")}
        isSubmitting={isSubmitting}
        onConfirm={confirmRevoke}
        error={submitError}
      >
        {t.rich("revokeConfirm", {
          email: deletingInvite?.email ?? "",
          strong: (chunks) => <strong className="text-foreground font-semibold">{chunks}</strong>,
        })}
      </ConfirmationModal>

      {/* Assign System Admin Modal */}
      <HakkenModal
        isOpen={isAssignModalOpen}
        onClose={() => { setIsAssignModalOpen(false); setSubmitError(""); }}
        title={t("assignSystemAdmin")}
      >
        <div className="flex flex-col gap-2 mb-6">
          <p className="text-secondary text-[14px] leading-relaxed">
            {t("attachExistingAdmin")}
          </p>
          {submitError && <Notice tone="problem">{submitError}</Notice>}
        </div>

        <form onSubmit={handleAssignSubmit} className="flex flex-col gap-5">
          <div className="flex flex-col gap-2">
            <FieldLabel htmlFor="company-assign-admin">{t("selectAdministrator")}</FieldLabel>
            <div className="relative">
              <Select
                id="company-assign-admin"
                className="w-full"
                value={selectedAdminId}
                onChange={setSelectedAdminId}
              >
                <option value="">{t("chooseAdmin")}</option>
                {unassignedSuperAdmins.map((admin) => (
                  <option key={admin._id} value={admin._id}>
                    {admin.name} ({admin.email})
                  </option>
                ))}
              </Select>
            </div>
          </div>

          <div className="flex justify-end gap-4 mt-6 pt-6 border-t border-line">
            <Button
              variant="ghost"
              onClick={() => setIsAssignModalOpen(false)}
            >
              {t("cancel")}
            </Button>
            <WriteButton
              type="submit"
              disabled={isSubmitting || !selectedAdminId}
              className={buttonClasses("brand")}
            >
              {isSubmitting ? t("assigning") : t("assignToWorkspace")}
            </WriteButton>
          </div>
        </form>
      </HakkenModal>

      <ConfirmationModal
        isOpen={!!detachingAdmin}
        onClose={() => { setDetachingAdmin(null); setSubmitError(""); }}
        title={t("detachSystemAdmin")}
        cancelLabel={t("cancel")}
        confirmLabel={isSubmitting ? t("detaching") : t("detach")}
        isSubmitting={isSubmitting}
        onConfirm={confirmDetach}
        error={submitError}
      >
        {t("detachConfirm", { name: detachingAdmin?.name || "" })}
      </ConfirmationModal>
    </div>
  );
}
