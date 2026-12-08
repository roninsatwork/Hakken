"use client";

import { useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { Button } from "./Button";

/** A step: its heading's words, the heading as shown when it names pages that open (`heading`), and its paragraphs. */
export type Step = { title: string; heading?: ReactNode; body: ReactNode[] };

/**
 * What to do as steps, a heading a row, each opening its fuller instruction (the Topics canvas, 6 December 2026;
 * Anthony: "a list of headings one per row with an accordion drop down with a decent description against each one
 * for the instructions", then "i'm thinking 2-4 paragraphs of text for each advice"). The first step is open to start.
 */
export function StepList({ steps }: { steps: readonly Step[] }) {
  const [open, setOpen] = useState<number[]>([0]);
  const flip = (at: number) => setOpen((now) => (now.includes(at) ? now.filter((step) => step !== at) : [...now, at]));
  return (
    <ol className="flex flex-col" data-part="step-list">
      {steps.map((step, at) => {
        const isOpen = open.includes(at);
        return (
          <li key={`${at}-${step.title}`} className="border-b border-border-dim/50 last:border-b-0">
            {step.heading === undefined ? (
              <Button variant="ghost" aria-expanded={isOpen} onClick={() => flip(at)} className="flex w-full cursor-pointer items-center gap-3 rounded-none px-0 py-3 text-left hover:bg-foreground/[0.02]">
                <span className="w-4 shrink-0 font-mono text-[13px] text-muted">{at + 1}</span>
                <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-foreground">{step.title}</span>
                <ChevronDown className={`h-4 w-4 shrink-0 text-muted transition-transform ${isOpen ? "rotate-180" : ""}`} />
              </Button>
            ) : (
              // A heading naming a page opens that page, so a link can't sit inside a button: the row still opens and
              // closes the step, the arrow is its button, and a click on a page's address opens the page.
              <div onClick={(event) => { if (!(event.target as HTMLElement).closest("a")) flip(at); }} className="flex w-full cursor-pointer items-center gap-3 py-3 hover:bg-foreground/[0.02]">
                <span className="w-4 shrink-0 font-mono text-[13px] text-muted">{at + 1}</span>
                <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-foreground">{step.heading}</span>
                <Button variant="icon" aria-expanded={isOpen} aria-label={step.title} onClick={(event) => { event.stopPropagation(); flip(at); }} className="shrink-0 p-0">
                  <ChevronDown className={`h-4 w-4 text-muted transition-transform ${isOpen ? "rotate-180" : ""}`} />
                </Button>
              </div>
            )}
            {isOpen ? (
              <div className="flex max-w-3xl flex-col gap-3 pb-4 pl-7 text-[13px] leading-relaxed text-foreground/80">
                {step.body.map((paragraph, line) => <p key={line}>{paragraph}</p>)}
              </div>
            ) : null}
          </li>
        );
      })}
    </ol>
  );
}
