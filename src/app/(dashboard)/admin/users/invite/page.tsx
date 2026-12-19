"use client";

import { lazy, Suspense, useState } from "react";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Loader2, Mail } from "lucide-react";
import { useTranslations } from "next-intl";
import type { Id } from "@/convex/_generated/dataModel";
import { useSystemSettings } from "@/src/context/SystemSettingsContext";
import { PageHeader } from "@/src/ui/components/screens/PageHeader";
import { Select } from "@/src/ui/components/screens/Select";
import { FieldLabel } from "@/src/ui/components/screens/SettingsCard";

const InviteDispatchScreen = lazy(() =>
  import("@/src/app/(dashboard)/admin/_features/invites/InviteDispatchScreen").then(
    ({ InviteDispatchScreen }) => ({ default: InviteDispatchScreen })
  )
);

function InviteLoading() {
  return (
    <div className="w-full flex items-center justify-center py-20">
      <Loader2 className="w-6 h-6 animate-spin text-muted" />
    </div>
  );
}

/**
 * Inviting anyone from the admin desk: the shared screen with this page's
 * own plain words, a three-way role choice, and — for super admins — a
 * workspace picker that decides which company the invite lands in. Words
 * that match the shared catalogue are not repeated here; the screen falls
 * back to `admin.invites` for them.
 */
export default function InviteUsersPage() {
  const t = useTranslations('admin.users.invitePage');
  const { platformName } = useSystemSettings();

  const user = useQuery(api.users.getMe);
  const isSuperAdmin = user?.role === "SUPER_ADMIN";
  const companyOptions = useQuery(api.companies.getCompanyOptions, isSuperAdmin ? {} : "skip") || [];

  const [inviteRole, setInviteRole] = useState<"USER" | "ADMIN" | "SUPER_ADMIN">("USER");
  const [inviteCompanyId, setInviteCompanyId] = useState<string>("");

  if (user === undefined) {
    return <InviteLoading />;
  }

  return (
    <Suspense fallback={<InviteLoading />}>
      <InviteDispatchScreen
      companyId={isSuperAdmin && inviteCompanyId ? (inviteCompanyId as Id<"companies">) : undefined}
      role={inviteRole}
      header={
        <PageHeader
          divider
          icon={<Mail className="h-6 w-6 text-brand" />}
          title={t('title')}
          description={t('description')}
        />
      }
      roleSelector={
        <div className="flex flex-col gap-1.5">
          <FieldLabel htmlFor="invite-role">{t('fields.role.label')}</FieldLabel>
          {/* A drop-down, never a pair of buttons that switch (AGENTS.md, "No view switches"). */}
          <Select
            id="invite-role"
            value={inviteRole}
            onChange={(value) => setInviteRole(value as "USER" | "ADMIN")}
            className="w-full"
            selectClassName="h-[38px]"
          >
            <option value="USER">{t('fields.role.standardUser')}</option>
            <option value="ADMIN">{t('fields.role.systemAdmin')}</option>
          </Select>
        </div>
      }
      targetingExtra={isSuperAdmin && (
        <div className="flex flex-col gap-1.5">
          <FieldLabel htmlFor="invite-company">{t('fields.company.label')}</FieldLabel>
          <Select
            id="invite-company"
            value={inviteCompanyId}
            onChange={setInviteCompanyId}
            className="w-full"
            selectClassName="h-[38px]"
          >
            <option value="">{t('fields.company.noCompany')}</option>
            {companyOptions.map((c) => (
              <option key={c._id} value={c._id}>{c.name}</option>
            ))}
          </Select>
        </div>
      )}
      previewCta={(label) => (
        /* Stays raw: an inert white-on-black mock inside the email preview, not a themed control. Square, as the app's own. */
        <button type="button" className="pointer-events-none bg-white px-5 py-2.5 text-[13px] font-medium text-black">
          {label}
        </button>
      )}
      text={{
        step1: t('steps.targeting'),
        step2: t('steps.payload'),
        emailLabel: t('fields.email.label'),
        emailPlaceholder: t('fields.email.placeholder'),
        saveTemplate: t('actions.saveTemplate'),
        saved: t('actions.synchronized'),
        headlineLabel: t('fields.headline.label'),
        bodyLabel: t('fields.body.label'),
        ctaLabel: t('fields.cta.label'),
        previewHeadlineEmpty: t('preview.headlineEmpty'),
        previewBodyEmpty: t('preview.bodyEmpty'),
        previewCtaEmpty: t('preview.ctaEmpty'),
        previewFooter: t('preview.footer', { platformName }),
        sending: t('actions.sending'),
        send: t('actions.sendInvitation'),
        sendSuccess: t('messages.sendSuccess'),
        sendError: t('messages.sendError'),
      }}
      />
    </Suspense>
  );
}
