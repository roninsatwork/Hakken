"use client";

import type { ReactNode } from "react";
import { AlertTriangle, CheckCircle2, Info, XCircle } from "lucide-react";
import { cn } from "@/src/ui/lib/utils";

/**
 * The explanation box (docs/developer/screen-kit.md, "Anatomy Of A List
 * Screen": title and description, then an explanation box if needed): a line
 * or two above a list or in a panel that says what is going on — and, as a
 * `warning`, what needs doing. With its own button when it has one (an undo,
 * a connect). One part where Sites, Search Console and the websites admin
 * drew about five (2026-10-03 clean-up).
 *
 * The icon says which it is — an "i" or a warning triangle — so the meaning
 * never rests on colour alone (Anthony is red/green colour blind).
 *
 * The look is look 3 of the "Six looks for the notice" canvas (Anthony,
 * 2026-11-24: "i dont like the background colour of these", then "3"): a thin
 * grey outline and no fill, the same for both tones. Only the icon takes the
 * warning colour. The drawing and the rule are in
 * docs/plans/assets/notice-look/.
 *
 * Two more tones came with the admin pages (docs/design-system/components/NoticeTones, agreed 17 December 2026):
 * `problem`, a cross, for something that failed, and `done`, a tick, for all well. Each tone but `info` shows its
 * colour in the icon and a thin line down its left edge only, never a fill.
 */
const TONES = {
  info: { icon: Info, colour: "text-brand", edge: "" },
  warning: { icon: AlertTriangle, colour: "text-warning", edge: "shadow-[inset_2px_0_0_var(--color-warning)]" },
  problem: { icon: XCircle, colour: "text-destructive", edge: "shadow-[inset_2px_0_0_var(--color-destructive)]" },
  done: { icon: CheckCircle2, colour: "text-success", edge: "shadow-[inset_2px_0_0_var(--color-success)]" },
} as const;

export type NoticeTone = keyof typeof TONES;

export function Notice({ tone = "info", children, action, className }: {
  tone?: NoticeTone;
  children: ReactNode;
  /** A button of its own, on the right. */
  action?: ReactNode;
  className?: string;
}) {
  const { icon: Icon, colour, edge } = TONES[tone];
  return (
    <div
      data-part="notice"
      data-part-variant={tone}
      role="status"
      // The new look (docs/design-system/components/Notice): square, in a thin line, its icon and its action each split
      // off by a line of their own.
      className={cn("flex items-stretch border border-line text-foreground", edge, className)}
    >
      <span className="flex shrink-0 items-center border-r border-line px-3.5">
        <Icon className={cn("h-4 w-4", colour)} aria-hidden="true" />
      </span>
      <span className="flex min-w-0 flex-1 items-center px-4 py-3.5 text-[13px] leading-relaxed">{children}</span>
      {action ? <span className="flex shrink-0 items-center border-l border-line px-3">{action}</span> : null}
    </div>
  );
}
