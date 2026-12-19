"use client";

import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Loader2 } from "lucide-react";
import { Select } from "@/src/ui/components/screens/Select";
import { FieldLabel } from "@/src/ui/components/screens/SettingsCard";
import { useTranslations } from "next-intl";
import { lazy, Suspense } from "react";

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

/** Inviting a system super admin: same desk as the workspace one, fixed role. */
export default function InviteSuperAdminsPage() {
  const t = useTranslations("admin.invites");
  const user = useQuery(api.users.getMe);
  const isSuperAdmin = user?.role === "SUPER_ADMIN";

  // Anyone who is not a super admin stays on the spinner, exactly as before:
  // the old page skipped its template query for them and so never left it.
  if (user === undefined || !isSuperAdmin) {
    return <InviteLoading />;
  }

  return (
    <Suspense fallback={<InviteLoading />}>
      <InviteDispatchScreen
        role="SUPER_ADMIN"
        roleSelector={
          <div className="flex flex-col gap-1.5">
            <FieldLabel htmlFor="invite-system-role">{t("roleQuestion")}</FieldLabel>
            <Select
              id="invite-system-role"
              value="SUPER_ADMIN"
              onChange={() => {}}
              disabled
              className="w-full"
              selectClassName="h-[38px] cursor-not-allowed"
            >
              <option value="SUPER_ADMIN">{t("systemSuperAdmin")}</option>
            </Select>
          </div>
        }
        previewCta={(label) => (
          /* Stays raw: an inert white-on-black mock inside the email preview, not a themed control. Square, as the app's own. */
          <button type="button" className="pointer-events-none bg-white px-5 py-2.5 text-[13px] font-medium text-black">
            {label}
          </button>
        )}
      />
    </Suspense>
  );
}
