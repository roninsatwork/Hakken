"use client";

import { Select } from "@/src/ui/components/screens/Select";
import { use, useState } from "react";
import type { Id } from "@/convex/_generated/dataModel";
import { useTranslations } from "next-intl";
import { FieldLabel } from "@/src/ui/components/screens/SettingsCard";
import { InviteDispatchScreen } from "@/src/app/(dashboard)/admin/_features/invites/InviteDispatchScreen";

/** Inviting people into this company's workspace. */
export default function InviteUsersPage({
  params,
}: {
  params: Promise<{ id: Id<"companies"> }>;
}) {
  const t = useTranslations("admin.invites");
  const { id: companyId } = use(params);
  const [inviteRole, setInviteRole] = useState<"USER" | "ADMIN" | "SUPER_ADMIN">("USER");

  return (
    <InviteDispatchScreen
      companyId={companyId}
      role={inviteRole}
      roleSelector={
        <div className="flex flex-col gap-2">
          <FieldLabel>{t("roleQuestion")}</FieldLabel>
          {/* A drop-down, not a pair of buttons (AGENTS.md, "No view switches": never a choice on a form). */}
          <Select
            aria-label={t("roleQuestion")}
            value={inviteRole}
            onChange={(next) => setInviteRole(next as typeof inviteRole)}
            className="w-full max-w-[320px]"
          >
            <option value="USER">{t("standardUser")}</option>
            <option value="ADMIN">{t("companyAdmin")}</option>
          </Select>
        </div>
      }
      previewCta={(label) => (
        /* Stays raw: an inert mock of the email's own button, in the email's colours, not a control on this page. */
        <button type="button" className="bg-white text-black font-medium px-5 py-2.5 text-[13px] pointer-events-none">
          {label}
        </button>
      )}
    />
  );
}
