"use client";

import { Children, createContext, isValidElement, useContext, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";

import { cn } from "@/src/ui/lib/utils";
import { ControlWords, controlFrame } from "./ControlFace";

/**
 * A dropdown with its arrow where a designer would put it.
 *
 * Padding will not do this. A native select draws its own arrow hard against
 * the control's right edge and ignores `padding-right` when placing it — that
 * padding moves the *text*, which is why an earlier attempt at this changed
 * nothing visible. Anthony, 2026-08-06: *"you have not fixed the down arrows."*
 *
 * So the native arrow is switched off and one is drawn in its place, inset from
 * the border like every other control in the section. It takes no pointer
 * events, so the whole control still opens the menu.
 *
 * Shared rather than repeated inline, because the reason this looked wrong in
 * three places at once is that it was written out three times.
 *
 * `chip` draws the same dropdown as a compact filter that names itself —
 * "Position" until a choice is made, then "Position: 1–3", the label dim and
 * the choice in full white behind a lighter border — and is as wide as its words rather than its longest option, so a search box
 * and four filters share one row (Anthony, 2026-09-26, showing Ahrefs'
 * Organic keywords: four dropdowns had wrapped onto a second line). The
 * native select still does the work, laid invisibly over the chip, so the
 * keyboard, the screen reader and the phone's own picker all behave as before.
 *
 * A chosen chip is grey, never the brand colour (Anthony, 2026-10-03: "the
 * filters should be grey", everywhere, user frontend and admin). Orange means
 * the page's action; a filter only narrows what is on screen. The words say
 * it is on, so nobody needs to tell a colour apart to see it.
 */
/** Set by a row that names its control beside it (`SettingRow`), so a drop-down in it draws no label of its own. */
export const NamedBeside = createContext(false);

export function Select({
  id,
  value,
  onChange,
  children,
  disabled = false,
  className = "",
  selectClassName = "",
  chip: given,
  bare = false,
  "aria-label": ariaLabel,
}: {
  id?: string;
  value: string | number;
  onChange: (value: string) => void;
  children: ReactNode;
  disabled?: boolean;
  /**
   * Width, on the wrapper.
   *
   * The arrow is positioned against the wrapper, so the wrapper has to be the
   * thing that is sized. Putting the width on the select instead left every
   * dropdown stretching to the full row and wrapping onto its own line.
   */
  className?: string;
  /**
   * Classes for the select itself.
   *
   * Merged rather than appended, so a caller can actually replace the height,
   * radius or padding — two class names for the same property in one string
   * leave the winner to stylesheet order, which is how a dropdown ended up 8px
   * shorter than the box beside it on the same row.
   */
  selectClassName?: string;
  /**
   * Draw it as a compact chip: `label` is what it says, and `choice` — the
   * chosen option's words, or nothing — follows the label, in grey.
   * `icon` sits before the words. `changed` says whether the chip is drawn
   * grey, for a setting that always has a choice: a chart's toolbar passes
   * false, so its chips look the same whatever is picked and the words say the
   * choice (Anthony, 2026-10-20: "I don't understand how these button colours
   * are supposed to work"; "same"). Without it, a chip with a choice is grey.
   */
  chip?: { label: string; choice?: string | null; icon?: ReactNode; changed?: boolean };
  "aria-label"?: string;
  /**
   * A drop-down inside a table row or a form, which its row or its field already names: no label of its own. Every
   * other drop-down wears its label, as Dates does (Anthony, 17 December 2026: "these options in the header don't look
   * like the dashboard standard please align them").
   */
  bare?: boolean;
}) {
  // A drop-down with a name and no field of its own (`id`) draws its name, a line and the chosen option, as Dates and
  // every filter do: COUNTRY | United Kingdom.
  const namedBeside = useContext(NamedBeside);
  const named = !given && !bare && !namedBeside && !id && ariaLabel ? { label: ariaLabel, choice: optionWords(children, value), changed: false } : undefined;
  const chip: typeof given = given ?? named;
  if (chip) {
    const picked = Boolean(chip.choice);
    const chosen = chip.changed ?? picked;
    return (
      <div
        data-part={named ? "select" : "filter"}
        data-part-label={chip.label}
        className={controlFrame(chosen, cn("relative focus-within:border-brand/50", disabled ? "opacity-60" : "", className))}
      >
        {chip.icon}
        {/* Hidden from a screen reader, which reads the select's own name and value instead. */}
        {/* Cut short with "…" when the chip is given a width to keep to. */}
        <span aria-hidden="true" className="flex min-w-0 items-center gap-2.5 self-stretch">
          <ControlWords label={chip.label} value={picked ? chip.choice : undefined} />
        </span>
        <ChevronDown className="pointer-events-none h-3.5 w-3.5 text-secondary" aria-hidden="true" />
        <select
          id={id}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          disabled={disabled}
          aria-label={ariaLabel ?? chip.label}
          // Over the whole chip and invisible: pressing anywhere on it opens the
          // list. The colours are for the list itself, which some systems draw
          // in the select's own.
          className="absolute inset-0 h-full w-full cursor-pointer appearance-none bg-background text-[13px] text-foreground opacity-0 disabled:cursor-default"
        >
          {children}
        </select>
      </div>
    );
  }

  return (
    <div data-part="select" data-part-label={ariaLabel} className={cn("relative inline-flex items-center", className)}>
      <select
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        disabled={disabled}
        aria-label={ariaLabel}
        className={cn(
          "h-[34px] w-full appearance-none border border-line-control bg-transparent pl-2.5 pr-9 text-[13px] text-foreground outline-none transition-colors focus:border-brand/50 disabled:opacity-60",
          selectClassName,
        )}
      >
        {children}
      </select>

      <ChevronDown
        className="pointer-events-none absolute right-2.5 h-3.5 w-3.5 text-secondary"
        aria-hidden="true"
      />
    </div>
  );
}

/** The words of the option a drop-down has chosen, for its face. */
function optionWords(children: ReactNode, value: string | number): string | null {
  let found: string | null = null;
  const look = (nodes: ReactNode) => Children.forEach(nodes, (node) => {
    if (found !== null || !isValidElement<{ value?: string | number; children?: ReactNode }>(node)) return;
    if (node.type === "option" && String(node.props.value) === String(value)) {
      const words = Children.toArray(node.props.children).filter((part) => typeof part === "string" || typeof part === "number").join("");
      found = words || null;
    } else if (node.props.children) look(node.props.children);
  });
  look(children);
  return found;
}
