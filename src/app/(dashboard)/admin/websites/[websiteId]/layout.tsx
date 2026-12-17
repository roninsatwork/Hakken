"use client";

import { lazy, Suspense, useState, type ReactNode } from "react";
import { useMutation, useQuery } from "convex/react";
import { useParams, useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Globe, Trash2, Users } from "lucide-react";

import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { DetailLayout } from "@/src/ui/components/screens/DetailLayout";
import { WriteButton } from "@/src/ui/components/screens/AccessLevel";
import { buttonClasses } from "@/src/ui/components/screens/Button";
import { LoadingBlock } from "@/src/ui/components/screens/LoadingBlock";
import HakkenEmptyState from "@/src/ui/components/feedback/HakkenEmptyState";
import { useAdminAction } from "@/src/hooks/useAdminAction";
import { formatDate } from "@/src/lib/dates";
import { SiteMark } from "@/src/app/(dashboard)/app/sites/_components/SiteMark";

const loadDeleteDialog = () => import("./DeleteWebsiteDialog");
const DeleteWebsiteDialog = lazy(() =>
  loadDeleteDialog().then((module) => ({ default: module.DeleteWebsiteDialog })),
);

/**
 * One website, as a record with tabs rather than one scroll.
 *
 * It held brand names and a watcher list on a single page until the host's own
 * lists arrived; with searches, questions and a competition graph beside them
 * that page would be the same fault the client-side screen has — five jobs down
 * one scroll. `DetailLayout` draws the title, the rule and the tab strip, the
 * same as companies and agents.
 *
 * **Delete lives here rather than on a tab**, because it is an action on the
 * record and not on any one part of it, and because it is the one thing on this
 * screen that reaches every company watching the host.
 */
export default function WebsiteRecordLayout({ children }: { children: ReactNode }) {
  const t = useTranslations("admin.websiteDetail");
  const params = useParams();
  const router = useRouter();
  const websiteId = params.websiteId as Id<"websites">;

  const website = useQuery(api.websites.getWebsiteById, { id: websiteId });
  const deleteWebsite = useMutation(api.websites.deleteWebsite);
  const action = useAdminAction({ scope: "admin-website-detail" });

  const [isDeleting, setIsDeleting] = useState(false);
  const [error, setError] = useState("");
  const [dialogActivated, setDialogActivated] = useState(false);

  if (website === undefined) {
    return <LoadingBlock label={t("loading")} className="h-24" />;
  }
  if (website === null) {
    return <HakkenEmptyState icon={Globe} title={t("notFound")} description={t("notFoundDescription")} />;
  }

  const handleOpenDelete = () => {
    void loadDeleteDialog();
    setDialogActivated(true);
    setError("");
    setIsDeleting(true);
  };

  const confirmDelete = async () => {
    setError("");
    const outcome = await action.run(() => deleteWebsite({ id: websiteId }), {
      suppressErrorToast: true,
      fallbackMessage: t("errors.deleteFailed"),
    });

    if (outcome.ok) {
      setIsDeleting(false);
      router.push("/admin/websites");
    } else {
      setError(outcome.message);
    }
  };

  const rootHref = `/admin/websites/${websiteId}`;
  // Only who watches it: its searches, questions, names, profile and
  // competitors are each company's own, set on that company's screen for the
  // website (docs/plans/active/company-level-website-facts-plan.md, CL6).
  const tabs = [
    { label: t("tabs.watchers"), href: rootHref, icon: Users },
  ];

  return (
    <>
      <DetailLayout
        rootHref={rootHref}
        tabs={tabs}
        back={{ label: t("back"), href: "/admin/websites" }}
        // Square when any company owns it, round when it is only ever a competitor, as the list draws it.
        leading={<SiteMark host={website.displayHost} iconUrl={website.iconUrl} owned={website.watchers.some((watcher) => watcher.relationship === "OWNED")} />}
        title={website.displayHost}
        description={
          website.nextPullAt
            // A day, never a time: each website is collected on its day of the month (monthly-collection-plan-2026-11-30.md).
            ? t("nextPullAt", { when: formatDate(website.nextPullAt) })
            : t("notFetched")
        }
        actions={
          <>
            {/* A removal is the outlined red Danger button, never cream. */}
            <WriteButton type="button" className={buttonClasses("destructive")} onClick={handleOpenDelete}>
              <Trash2 className="h-4 w-4" />
              {t("deleteWebsite")}
            </WriteButton>
          </>
        }
      >
        {children}
      </DetailLayout>

      {dialogActivated ? (
        <Suspense fallback={null}>
          <DeleteWebsiteDialog
            host={isDeleting ? website.displayHost : null}
            affected={website.watchers.map((watcher) => ({
              companyName: watcher.companyName,
              detail: watcher.againstHost
                ? t("lostAsCompetitorOf", { host: watcher.againstHost })
                : t("lostAsTheirOwn"),
            }))}
            onClose={() => {
              setIsDeleting(false);
              setError("");
            }}
            onConfirm={confirmDelete}
            isSubmitting={action.isBusy()}
            error={error}
          />
        </Suspense>
      ) : null}
    </>
  );
}
