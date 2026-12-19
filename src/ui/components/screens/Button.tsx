"use client";

import type { ButtonHTMLAttributes, Ref } from "react";
import { cn } from "@/src/ui/lib/utils";

/**
 * The button, said once.
 *
 * 387 screens-worth of `<button>` elements were counted on 2026-08-19, and
 * each one invents its own padding, corner radius and hover shade. They are
 * not 387 designs — read together they collapse into a handful of recipes,
 * copied by eye and drifting a token at a time: a dark call-to-action drawn
 * 55 times with two different hovers, a bordered grey workhorse drawn ~50
 * ways, a borderless cancel drawn wherever a modal needed one. This freezes
 * the recipes that actually recur, exactly as they are on screen today —
 * moving onto a variant should not shift a button by a pixel.
 *
 * Nine variants, each the most-repeated exact recipe of a real family:
 *
 * - `primary` — the dark call-to-action: solid foreground, dims on hover.
 * - `pill` — the same call-to-action in its rounded-full, bold, glowing form,
 *   used on hero moments like empty states and upload panels.
 * - `quiet` — the bordered grey workhorse that sits inside tables and panels.
 * - `ghost` — no border, no background until hovered; the modal Cancel.
 * - `accent` — brand-tinted chip with a brand border, for the secondary
 *   action that should still catch the eye.
 * - `destructive` — the red-tinted confirm used before deleting something.
 * - `icon` — a round hit-target around a single icon.
 * - `brand` — the solid brand-filled call-to-action (white text on brand),
 *   frozen 2026-08-21 from the ~16 sites the admin button migration found
 *   drawing it by hand; sizes drift per site and merge via className.
 * - `outline` — the bordered chip with no fill and no hover fill, only a
 *   text-colour lift; frozen 2026-08-21 from the recurring bordered-cancel
 *   family the same migration surfaced.
 *
 * Two rules the element itself gets wrong are fixed here and not optional:
 * the type defaults to `"button"`, never the silent form-submit a bare
 * `<button>` means; and keyboard focus is always visible, drawn only for
 * keyboard users so pointer clicks look exactly as they did.
 *
 * `className` merges after the variant (tailwind-merge), so a screen may
 * adjust size or spacing — `text-[11px]`, `w-full` — without leaving the
 * kit. A button whose colours or behaviour genuinely match no variant should
 * stay a raw `<button>` and its file stays in the frozen count in
 * scripts/screen-kit-allowlist.json, which may shrink, never grow.
 */

export type ButtonVariant =
  | "primary"
  | "pill"
  | "quiet"
  | "ghost"
  | "accent"
  | "destructive"
  | "icon"
  | "brand"
  | "outline";

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  // The new look (docs/design-system/components/Button, 17 December 2026): every button square. The main button is solid
  // cream with dark words, the rest are outlined. `primary`, `brand` and `pill` are all the main button now.
  primary:
    "inline-flex items-center justify-center gap-2 min-h-[38px] py-1.5 px-[18px] bg-brand text-on-brand border border-brand text-[13px] font-medium " +
    "hover:opacity-90 transition-opacity disabled:opacity-40",
  pill:
    "inline-flex items-center justify-center gap-2 min-h-[38px] py-1.5 px-[18px] bg-brand text-on-brand border border-brand text-[13px] font-medium " +
    "hover:opacity-90 transition-opacity disabled:opacity-40 disabled:cursor-not-allowed",
  quiet:
    "px-3 py-1.5 border border-line-control bg-transparent text-[12px] " +
    "font-medium text-foreground hover:bg-foreground/[0.04] " +
    "transition-colors disabled:opacity-50",
  ghost:
    "px-5 py-2.5 text-[13px] font-medium text-secondary " +
    "hover:text-foreground hover:bg-foreground/5 transition-colors disabled:opacity-50",
  accent:
    "px-3 py-2 border border-brand/60 bg-transparent text-brand text-[12px] " +
    "font-medium hover:bg-brand/10 transition-colors disabled:opacity-50",
  destructive:
    "inline-flex items-center justify-center gap-2 min-h-[38px] py-1.5 px-[18px] border border-destructive/60 bg-transparent text-destructive " +
    "text-[13px] font-medium hover:bg-destructive/10 transition-colors disabled:opacity-50",
  icon: "p-2 text-secondary hover:text-foreground hover:bg-foreground/5 transition-colors",
  brand:
    "inline-flex items-center justify-center gap-2 min-h-[38px] py-1.5 px-[18px] bg-brand text-on-brand border border-brand text-[13px] font-medium " +
    "hover:opacity-90 transition-opacity disabled:opacity-40",
  outline:
    "inline-flex items-center justify-center gap-2 min-h-[38px] py-1.5 px-[18px] border border-foreground/30 bg-transparent text-foreground " +
    "hover:bg-foreground/[0.04] text-[13px] font-medium transition-colors disabled:opacity-50",
};

/** Keyboard focus is visible on every variant; a pointer click shows nothing new. */
const FOCUS_CLASSES =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand";

type ButtonProps = {
  variant: ButtonVariant;
  /** For the rare screen that must reach the element — to focus it, or anchor a menu. */
  ref?: Ref<HTMLButtonElement>;
} & ButtonHTMLAttributes<HTMLButtonElement>;

export function Button({ variant, type = "button", className, ref, ...buttonProps }: ButtonProps) {
  return (
    <button
      ref={ref}
      type={type}
      className={cn(VARIANT_CLASSES[variant], FOCUS_CLASSES, className)}
      {...buttonProps}
    />
  );
}

/**
 * A variant's look, for a link that only takes you somewhere but sits beside buttons and must look like one, such as the
 * wiki map's "Open the page" beside its buttons (brought over from the upstream framework on 2026-11-21,
 * wiki-sonae-catch-up-plan-2026-11-21.md, S3). A link stays a link, so it opens in a new tab and reads as a link to
 * someone listening; only the look is shared.
 */
export function buttonClasses(variant: ButtonVariant, className?: string) {
  return cn(VARIANT_CLASSES[variant], FOCUS_CLASSES, className);
}
