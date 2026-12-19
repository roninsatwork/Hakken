"use client";

import type { ReactNode } from "react";
import { cn } from "@/src/ui/lib/utils";
import { LAYER } from "@/src/ui/lib/layers";
import { DetailTabs, type DetailTab } from "./DetailTabs";
import { BackRow } from "./PageHeader";

type AdminDetailLayoutProps = {
  actions?: ReactNode;
  /**
   * The quiet way back to the list the record opened from, on its own line above the title: "← Companies". It takes the
   * place of a second "Back to Companies" button beside the page's action (docs/design-system/components/DetailLayout,
   * agreed 17 December 2026).
   */
  back?: { label: string; href: string };
  children: ReactNode;
  className?: string;
  contentClassName?: string;
  description?: ReactNode;
  headerClassName?: string;
  leading?: ReactNode;
  rootHref: string;
  tabs: DetailTab[];
  title: ReactNode;
};

export function DetailLayout({
  actions,
  back,
  children,
  className,
  contentClassName,
  description,
  headerClassName,
  leading,
  rootHref,
  tabs,
  title,
}: AdminDetailLayoutProps) {
  return (
    <div className={cn("flex flex-col gap-6 w-full h-full pl-2", className)}>
      {/* Above the page body so the tab dropdowns clear it, but below the app
          header, which owns the account menu. Raised to the sidebar's level
          this block sat over that menu, and "Back to Agents" drew straight
          through it. PAGE_CHROME is defined below HEADER, so the role now
          guarantees what the hand-picked number only happened to get right. */}
      <div className={cn("flex flex-col gap-[22px] relative", LAYER.PAGE_CHROME, headerClassName)}>
        {/* The new look (docs/design-system/components/DetailLayout, 17 December 2026): the quiet back row, then the cream
            icon, the title and its line, the page's one action on the right, then the tabs between two lines. */}
        <div className="flex flex-col gap-3.5">
          {back ? <BackRow label={back.label} href={back.href} /> : null}
          <header data-part="record-header" className="flex flex-col sm:flex-row items-start justify-between gap-4">
            <div className="flex items-start gap-3.5 min-w-0">
              {leading ? <span className="mt-1 flex shrink-0">{leading}</span> : null}
              <div className="flex flex-col gap-1 min-w-0">
                <h1 data-part-title className="text-[24px] font-semibold leading-tight text-foreground flex items-center gap-3">
                  {title}
                </h1>
                {description ? (
                  <p className="text-[13px] text-secondary max-w-2xl truncate">
                    {description}
                  </p>
                ) : null}
              </div>
            </div>

            {actions ? <div className={cn("flex items-center gap-3", LAYER.PAGE_CHROME)}>{actions}</div> : null}
          </header>
        </div>

        <DetailTabs tabs={tabs} rootHref={rootHref} />
      </div>

      <div
        className={cn(
          "relative flex-1 flex flex-col min-h-0 bg-transparent pt-4",
          LAYER.CONTENT,
          contentClassName,
        )}
      >
        {children}
      </div>
    </div>
  );
}
