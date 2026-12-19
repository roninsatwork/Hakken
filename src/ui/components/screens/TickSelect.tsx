"use client";

import { useEffect, useId, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import { useTranslations } from "next-intl";

import { cn } from "@/src/ui/lib/utils";
import { ControlWords, MENU_PANEL, controlFrame } from "./ControlFace";
import { LAYER } from "@/src/ui/lib/layers";
import { Button } from "./Button";
import { Checkbox } from "./Checkbox";

/**
 * A dropdown of tick boxes: `Select`'s chip, which opens a panel to tick any
 * mix of its choices (Anthony, 2026-10-20, drawn on the page-conversion
 * canvas and approved: "go with channels, I want it as per the design" —
 * Conversions and Channels on a chart's toolbar). The chip says its every
 * words while every choice is ticked ("Websites: Every website"), and its label
 * alone, drawn grey, once one is left out: never the names ticked (Anthony,
 * 1 December 2026, of "Websites: chilliapple.co.uk, plugandplaydesign.co.uk":
 * "this drop down should not show the selected in the heading like this, this
 * is awful ux"), and never a count, as no filter shows one.
 *
 * "Select all" and "Deselect all" head the panel (Anthony, 2026-10-20: "can
 * we add select all and deselect all options to the dropdowns"), so one choice
 * is two clicks: deselect all, then tick it. Nothing ticked is allowed; the
 * screen says what to tick. It closes on Escape (back to the chip), on a click
 * outside it, and on the chip again. Grey when narrowed, as every filter chip
 * (never the brand colour).
 */
export function TickSelect({ label, choices, ticked, onChange, everyWord, said, changed, align = "start" }: {
  label: string;
  /** A `colour` draws that choice's dot before its name, as the map beside the menu draws it. */
  choices: ReadonlyArray<{ key: string; label: string; colour?: string }>;
  ticked: readonly string[];
  onChange: (next: string[]) => void;
  /** What the chip says when every choice is ticked: "Every channel". */
  everyWord: string;
  /** What the chip says instead, for a state the screen has a name for: All pages opens on "All but search and basket". */
  said?: string | null;
  /**
   * Whether the chip is drawn grey, as `Select`'s `changed`: a chart's toolbar
   * passes false, so its chips look the same whatever is ticked. Without it,
   * grey whenever not every choice is ticked.
   */
  changed?: boolean;
  /**
   * Which edge the panel opens from: the chip's left, or its right for a menu at the right end of a row, so the panel
   * stays on the page (Generative Search's Show menu, generative-search-mentions-plan-2026-11-24.md, G4).
   */
  align?: "start" | "end";
}) {
  const t = useTranslations("ui.tickSelect");
  const [open, setOpen] = useState(false);
  const wrapper = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const panelId = useId();

  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (wrapper.current && !wrapper.current.contains(event.target as Node)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  // By what is ticked, never how many: three ticks, two of them gone from these dates, against three others said "Every" (18 December 2026).
  const every = choices.every((choice) => ticked.includes(choice.key));
  const words = said ?? (every ? everyWord : "");
  const narrowed = changed ?? !every;
  const toggle = (key: string, on: boolean) => {
    const next = on ? [...ticked, key] : ticked.filter((one) => one !== key);
    // In the choices' own order, whatever order they were ticked in.
    onChange(choices.map((choice) => choice.key).filter((one) => next.includes(one)));
  };

  return (
    <div ref={wrapper} className="relative inline-flex">
      {/* The kit's outline button, drawn as `Select`'s chip. */}
      <Button
        variant="outline"
        ref={button}
        data-part="filter"
        data-part-label={label}
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((before) => !before)}
        className={controlFrame(narrowed, "min-h-0 hover:text-foreground")}
      >
        {/* Empty "every" words show the label alone when every choice is ticked: "Tracked websites" (Anthony, 27 November 2026,
            "Just - Tracked Websites"). Anything narrower shows the label alone too, the chip grey: the panel says what's ticked. */}
        <ControlWords label={label} value={words || undefined} />
        <ChevronDown className="pointer-events-none h-3.5 w-3.5 text-secondary" aria-hidden="true" />
      </Button>
      {open ? (
        <div id={panelId} role="group" aria-label={label} className={cn("absolute top-full mt-1", align === "end" ? "right-0" : "left-0", "flex w-max min-w-[220px] flex-col gap-2 p-3", MENU_PANEL, LAYER.PAGE_MENU)}>
          <div className="-mx-1 -mt-1 flex items-center gap-1 border-b border-line pb-2">
            <Button variant="ghost" className="px-2 py-1 text-[13px]" disabled={every} onClick={() => onChange(choices.map((choice) => choice.key))}>{t("selectAll")}</Button>
            <Button variant="ghost" className="px-2 py-1 text-[13px]" disabled={ticked.length === 0} onClick={() => onChange([])}>{t("deselectAll")}</Button>
          </div>
          {choices.map((choice) => (
            <Checkbox key={choice.key} label={choice.label} colour={choice.colour} checked={ticked.includes(choice.key)} onChange={(on) => toggle(choice.key, on)} />
          ))}
        </div>
      ) : null}
    </div>
  );
}
