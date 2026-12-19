"use client";

import { useId } from "react";
import type { ReactNode } from "react";
import { Check } from "lucide-react";
import { cn } from "@/src/ui/lib/utils";

/**
 * A tick box, said once.
 *
 * The kit covered tables, fields, buttons and headings, and the screen-kit
 * check enforced all four — but it deliberately skipped tick boxes, because
 * flagging one would have been a build failure with no correct fix: there was
 * no shared part to move onto. Nineteen screens drew their own in the meantime
 * and drifted exactly as far as you would expect, in the size of the box, the
 * weight of the label beside it and whether the label was tied to it at all.
 *
 * Anthony found it on the workspace Features screen, 2026-08-22: *"this is not
 * our standard table and looks like a new style."* That screen is a table now,
 * and this is what sits in its last column.
 *
 * The label is tied to the box by id rather than by wrapping it, for the same
 * reason `Field` ties its own: the association is the part screens skip, and an
 * untied label is silent to a screen reader and does not focus the box when
 * clicked. `labelHidden` keeps that tie while dropping the visible text, for a
 * box inside a table cell whose row already says what it is.
 */

type CheckboxProps = {
  label: string;
  /** A colour drawn as a dot before the label, as the chart or map beside it draws it. */
  colour?: string;
  checked: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
  /**
   * Keep the label for whoever is listening, but not for whoever is looking.
   *
   * As on `Field`: for a box whose meaning is already on screen beside it — a
   * column of tick boxes in a table whose other columns name the row. The label
   * still exists and is still tied to the box; only the visible text goes.
   */
  labelHidden?: boolean;
  /**
   * A tooltip on the box: why it cannot be ticked, when it is disabled for a
   * reason worth saying — a limit reached (a prompt's fan-out queries, 2026-09-28).
   */
  title?: string;
  /**
   * A box that fills its table cell: a click anywhere in the cell ticks it, the cell lights when pointed at, and the
   * square is 18px (Anthony, 17 December 2026: "i find the tick boxes very hard to click on - and often click on the
   * row"). Only for a cell that holds the box alone and is positioned (`relative`), as `tickColumn`'s is. The label is
   * hidden, as with `labelHidden`.
   */
  fillsCell?: boolean;
  className?: string;
  id?: string;
};

export function Checkbox({
  label,
  colour,
  checked,
  onChange,
  disabled,
  labelHidden,
  title,
  fillsCell,
  className,
  id,
}: CheckboxProps) {
  const generatedId = useId();
  const boxId = id ?? generatedId;

  // Square, 16px, solid cream with a dark tick when ticked (the new look, docs/design-system/components/Checkbox). Still the
  // browser's own tick box underneath, so keyboard, form and screen reader behave as they always have.
  const size = fillsCell ? "h-[18px] w-[18px]" : "h-4 w-4";
  const box = (
    // A box that can't be ticked is dimmed, as the browser's own box was. The plain label does it for its whole label.
    <span className={cn("relative inline-flex shrink-0", size, disabled && (fillsCell || labelHidden) && "opacity-40")}>
      <input
        type="checkbox"
        id={boxId}
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
        className={cn(
          "peer cursor-[inherit] appearance-none border border-line-control bg-transparent checked:border-brand checked:bg-brand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand",
          size,
          // Pointing anywhere in the cell brightens the square's line, so it's plain the cell is the tick.
          fillsCell && "group-hover/tick:enabled:not-checked:border-foreground",
        )}
      />
      <Check aria-hidden="true" strokeWidth={3} className={cn("pointer-events-none absolute inset-0 m-auto hidden text-on-brand peer-checked:block", fillsCell ? "h-3 w-3" : "h-[11px] w-[11px]")} />
    </span>
  );

  if (fillsCell) {
    // The label covers the whole cell and is still tied to the box by id. A click on it ticks the box.
    return (
      <label
        data-part="checkbox"
        data-part-label={label}
        htmlFor={boxId}
        title={title}
        className={cn(
          "group/tick absolute inset-0 flex items-center justify-center transition-colors",
          disabled ? "cursor-not-allowed" : "cursor-pointer hover:bg-hover",
          className,
        )}
      >
        <span className="sr-only">{label}</span>
        {box}
      </label>
    );
  }

  if (labelHidden) {
    return (
      <span data-part="checkbox" data-part-label={label} title={title} className={cn("inline-flex items-center", className)}>
        <label htmlFor={boxId} className="sr-only">{label}</label>
        {box}
      </span>
    );
  }

  return (
    <label
      data-part="checkbox"
      data-part-label={label}
      htmlFor={boxId}
      title={title}
      className={cn(
        "flex w-fit items-center gap-2.5 text-[13px] text-foreground",
        disabled ? "cursor-not-allowed opacity-60" : "cursor-pointer",
        className,
      )}
    >
      {box}
      {colour ? <svg aria-hidden="true" width={8} height={8} className="shrink-0"><circle cx={4} cy={4} r={4} fill={colour} /></svg> : null}
      {label as ReactNode}
    </label>
  );
}
