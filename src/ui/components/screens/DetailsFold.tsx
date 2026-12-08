"use client";

import { useId, useState, type ReactNode } from "react";
import { useHashOpens } from "@/src/hooks/useHashOpens";
import { FoldButton } from "./SettingsCard";

/**
 * The details under a chart, folded away (the SEO Report, drawn and agreed on 7 December 2026; Anthony: "under each
 * chart we need to see the details", then "close the accordions as default please"). Its row is the one `SettingsCard`
 * draws for a folding card (`FoldButton`), with no card round it, as what it opens is a table with a box of its own.
 * It starts closed, and what it holds isn't drawn until it opens, so a list read for it is read only then.
 *
 * `id` names it on the page: it sits at `#{id}-details`, and a `Figure` whose `href` is that opens it there, on the
 * same page (`useHashOpens`). `also` are more addresses that open it, for a figure that opens it on one view of its
 * table; `onOpens` hears which one did.
 */
export function DetailsFold({ id, title, also = [], onOpens, children }: {
  id: string;
  /** The row's words: "Details". */
  title: string;
  also?: readonly string[];
  onOpens?: (hash: string) => void;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const panel = useId();
  const own = `#${id}-details`;
  useHashOpens([own, ...also], (hash) => {
    setOpen(true);
    onOpens?.(hash);
  });
  return (
    <div id={`${id}-details`} data-part="details-fold" data-part-label={title} className="flex scroll-mt-6 flex-col gap-3">
      <FoldButton title={title} open={open} onToggle={() => setOpen(!open)} controls={panel} tone="secondary" />
      {open ? <div id={panel}>{children}</div> : null}
    </div>
  );
}
