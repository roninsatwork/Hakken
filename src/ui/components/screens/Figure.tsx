"use client";

import { createContext, isValidElement, useCallback, useContext, useId, useLayoutEffect, useRef, useState, type ReactElement, type ReactNode } from "react";
import { ArrowRight, Info } from "lucide-react";
import Link from "next/link";
import { cn } from "@/src/ui/lib/utils";
import { LAYER } from "@/src/ui/lib/layers";
import { Button } from "./Button";
import { tellFigureDrawn } from "./figureRule";

/**
 * One headline figure: what it is, the number, and a line under it — the
 * change, or what the number means. The number box of every screen: Sites'
 * and Search Console's hero boxes, and admin's cost and to-do figures, which
 * each drew their own until the 2026-10-03 clean-up (one part per shape,
 * Anthony: "we need to keep a ui standard app wide").
 *
 * With `href` the figure opens the records behind it, and says so with an
 * arrow (docs/plans/active/sites-ux-updates-plan.md §3, "every number opens
 * the records behind it"); without one it is only read. `framed={false}` for
 * figures inside a panel that is already the card. `mark` goes before the label when the
 * figure is about one website — its `SiteMark` — as the competitor cards are.
 */
/**
 * A grey line under the number says what it means ("Of these visits", "Your competitors average 5.0"). Those lines go
 * into the (i) beside the name, so under the number there's the change line and nothing else (Anthony, 17 December
 * 2026: "i want to add a (i) button to each hero box which contains the text that's underneath the numbers - we can then
 * remove the second text from the hero boxes"). A screen can say it itself with `about`.
 */
function meaningLine(detail: ReactNode): ReactNode | undefined {
  // Plain words handed in as the detail are what the number means too: a change line is always drawn (`Change`,
  // `ThanBefore`), never plain words.
  if (typeof detail === "string") return detail;
  if (!isValidElement(detail) || detail.type !== "span") return undefined;
  const { className, children } = (detail as ReactElement<{ className?: string; children?: ReactNode }>).props;
  return /\btext-(secondary|muted)\b/.test(className ?? "") ? children : undefined;
}

/**
 * The (i) beside a figure's name and the box it opens under the name: the name in small capitals, then what it means,
 * left-aligned, in a thin line (Anthony, 17 December 2026: "this is really hard to read - this needs better spacing,
 * left alignment etc"). The last figure of a row opens it to the left. The name is drawn by the box's own style, so a
 * screen reader and a figure's words hear it once. The box is hidden from a link's name and read through the (i)'s
 * description, so a figure that opens its list is still heard as its name.
 */
function FigureInfo({ label, about }: { label: string; about: string }) {
  return (
    <Button
      variant="ghost"
      aria-label={`About ${label}`}
      aria-describedby={about}
      onClick={(event) => { event.preventDefault(); event.stopPropagation(); }}
      className="ml-1.5 inline-flex h-auto shrink-0 p-0 align-[-2px] text-muted hover:bg-transparent hover:text-foreground focus-visible:text-foreground"
      data-figure-info
    >
      <Info className="h-[13px] w-[13px]" aria-hidden="true" />
    </Button>
  );
}

/**
 * What the (i) opens. It sits last in the figure, after the number and its change, so the figure's words read in order;
 * it shows while the (i) is pointed at or focused (`group-has`), drawn just under the name.
 */
function FigureAbout({ id, label, about }: { id: string; label: string; about: ReactNode }) {
  return (
    <div
      id={id}
      role="tooltip"
      aria-hidden="true"
      data-name={label}
      data-figure-about
      className={`pointer-events-none invisible absolute left-5 top-[40px] ${LAYER.PAGE_MENU} w-[280px] border border-line bg-card px-4 py-3.5 text-left text-[13px] font-normal normal-case leading-[1.55] tracking-normal text-foreground opacity-0 shadow-lg transition-opacity group-has-[[data-figure-info]:hover]/figure:visible group-has-[[data-figure-info]:hover]/figure:opacity-100 group-has-[[data-figure-info]:focus-visible]/figure:visible group-has-[[data-figure-info]:focus-visible]/figure:opacity-100 group-last/figure:left-auto group-last/figure:right-5 before:mb-2 before:block before:text-[11px] before:font-medium before:uppercase before:tracking-[0.08em] before:text-secondary before:content-[attr(data-name)]`}
    >
      {about}
    </div>
  );
}

/**
 * What a figure's number means, said by a part drawn under it ("Of these visits", "In the United Kingdom"): in a
 * `Figure` it goes in the (i) and draws nothing, anywhere else it's a grey line. For words a screen builds beside its
 * change line, where `Figure` can't see them as its `about`.
 */
export function FigureNote({ children, className }: { children: string | null | undefined; className?: string }) {
  const inFigure = useFigureAbout(children);
  if (inFigure || !children) return null;
  return <span className={cn("block text-secondary", className)}>{children}</span>;
}

/** Set by a `FigureRow` to how many it stands across, so its figures draw the row's inner lines rather than a box each. */
const InRow = createContext<number | null>(null);

/** Words ending as a sentence does, so two sit together in the (i): "Of these visits. Compared with October." */
function sentence(words: string): string {
  const said = words.trim();
  return /[.!?…]$/.test(said) ? said : `${said}.`;
}

/** Two things said in a figure's (i), one after the other as sentences. */
function joinAbout(first: ReactNode | undefined, then: ReactNode | undefined): ReactNode | undefined {
  if (first === undefined || first === null || first === "") return then;
  if (then === undefined || then === null || then === "") return first;
  // Each its own piece of text, so a screen reader and a test each find "Of these visits" whole.
  return <><span>{typeof first === "string" ? sentence(first) : first}</span> <span>{then}</span></>;
}

/** Set by a `Figure`, so a part drawn under its number can put words in its (i) (`useFigureAbout`). */
const InFigure = createContext<((part: string, words: string | null) => void) | null>(null);

/**
 * Puts words in the (i) of the figure this part is drawn in, and says whether it is in one. A change line says only
 * the move under the number, "▲ 4 more", and what that's set against goes in the (i), "Compared with the same days last
 * month." (Anthony, 17 December 2026: "there are still a lot of pages that dont use the standard hero box"; the line
 * under Search Console's clicks still said "4 more than the same days last month"). Outside a figure it does nothing,
 * and the part says the whole line itself.
 */
export function useFigureAbout(words: string | null | undefined): boolean {
  const tell = useContext(InFigure);
  const part = useId();
  const said = words ? sentence(words) : null;
  useLayoutEffect(() => {
    tell?.(part, said);
  }, [tell, part, said]);
  // Taken out only when the part goes, so a change of words keeps its place in the (i).
  useLayoutEffect(() => () => tell?.(part, null), [tell, part]);
  return tell !== null;
}

export function Figure({ label, value, detail: given, about: said, href, arrow = true, framed = true, named = false, nameFromData = false, mark, foot }: {
  /**
   * The box's name: one line that fits a row of four at 1,330 wide, never cut (Anthony, 17 December 2026: "we cant have
   * [titles too long] on any box on the site"). A long name is said short, "CTR", with the rest in `about`.
   */
  label: string;
  value: ReactNode;
  /** The change line under the number. A grey line saying what the number means goes into the (i) instead. */
  detail?: ReactNode;
  /** What the figure means, in the (i) beside its name. A grey line under the number joins it there. */
  about?: ReactNode;
  /**
   * The name comes from the client's own data, such as a conversion's name, so no one can make it shorter: it's cut
   * with "…" when it doesn't fit, and is whole on hover and in the (i).
   */
  nameFromData?: boolean;
  href?: string;
  /** Off where pressing filters the page rather than opening another (Tracking health; Anthony, 2026-11-06: no arrows on its boxes). */
  arrow?: boolean;
  framed?: boolean;
  /** The value is a name, not a number: smaller, so "Organic Search" doesn't fill the box over two lines (Anthony, 2026-11-06). */
  named?: boolean;
  mark?: ReactNode;
  /**
   * Something drawn at the figure's foot, such as `DayBars` of its days (the Dashboard's four numbers,
   * dashboard-way-1-plan-2026-11-21.md). It sits at the bottom of the box, so in a row of figures the feet always line up
   * however many lines the words above take (Anthony, 21 November 2026: "the graphs on the hero boxes always line up").
   */
  foot?: ReactNode;
}) {
  const across = useContext(InRow);
  const inRow = across !== null;
  const aboutId = useId();
  const opens = Boolean(href && arrow);
  const moved = meaningLine(given);
  const [heardBy, setHeardBy] = useState<Record<string, string>>({});
  const tell = useCallback((part: string, words: string | null) => setHeardBy((was) => {
    if (words === null) {
      if (!(part in was)) return was;
      const { [part]: _gone, ...rest } = was;
      return rest;
    }
    return was[part] === words ? was : { ...was, [part]: words };
  }), []);
  const heard = Object.values(heardBy).join(" ") || null;
  // What the box says about itself first, then a grey line drawn under its number, then what a part drawn there adds.
  const whole = nameFromData ? sentence(label) : undefined;
  const meaning = joinAbout(joinAbout(whole, said), moved);
  // What the number means, then what its change is set against, as one paragraph: the board's "How many reviews this
  // office has on Google. You had 14 in November."
  const about = joinAbout(meaning, heard ?? undefined);
  const detail = moved !== undefined ? undefined : given;
  const lineRef = useRef<HTMLDivElement>(null);
  // The rule for the line under the number: only the move. The tests listen; the app never pays for it (`figureRule.ts`).
  useLayoutEffect(() => {
    tellFigureDrawn({ label, columns: across ?? 4, info: about !== undefined, opens, fromData: nameFromData }, lineRef.current);
  });
  // No figure has a wash behind it (Anthony, 17 December 2026: "this is not our hero box design please amend it"): every
  // figure is the Dashboard's, lines between and nothing behind. `emphasis`, which drew one, is gone.
  // The new look (docs/design-system/components/Figure, 17 December 2026): the name in small spaced capitals with an
  // arrow on the right when the figure opens its list, the number in the numbers' face, no box but thin lines.
  // Heard as "Clicks →", as the figure has always been named; seen as the arrow in the top corner. The (i) sits inside
  // the name, so the name stays a direct child of the figure and a screen reads a figure's words from its name's parent.
  const name = (
    <div data-part-title title={nameFromData ? label : undefined} className={cn("min-w-0 truncate text-[11px] font-medium uppercase tracking-[0.08em] text-secondary", opens && "pr-5")}>
      {label}{opens ? <>{" "}<span className="sr-only">→</span></> : null}
      {about !== undefined ? <FigureInfo label={label} about={aboutId} /> : null}
    </div>
  );
  const body = (
    <>
      {mark !== undefined ? <div className="flex min-w-0 items-center gap-2">{mark}{name}</div> : name}
      {opens ? <ArrowRight className={cn("absolute h-[13px] w-[13px] text-muted", framed ? "right-5 top-[20px]" : "right-0 top-[2px]")} aria-hidden="true" /> : null}
      <div className={cn("mt-2 text-foreground", named ? "text-[16px] font-semibold" : "font-mono text-[32px] font-medium leading-[1.15] tracking-[-0.03em] tabular-nums")}>{value}</div>
      {detail !== undefined ? <div ref={lineRef} className="mt-2 text-[12.5px] empty:hidden">{detail}</div> : null}
      {foot !== undefined ? <div data-part="figure-foot" className="mt-auto pt-4">{foot}</div> : null}
      {about !== undefined ? <FigureAbout id={aboutId} label={label} about={about} /> : null}
    </>
  );
  const drawn = <InFigure.Provider value={tell}>{body}</InFigure.Provider>;
  const frame = cn(
    "relative min-w-0",
    framed
      ? cn(inRow ? "border-b border-r border-line" : "border border-line", "px-5 pt-[18px] pb-4")
      : "",
    "group/figure",
    foot !== undefined && "flex flex-col",
  );
  if (!href) return <div data-part="figure" className={frame}>{drawn}</div>;
  return (
    <Link
      data-part="figure"
      href={href}
      className={cn(
        frame,
        "transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand",
        framed ? "hover:bg-foreground/[0.03]" : "hover:opacity-90",
      )}
    >
      {drawn}
    </Link>
  );
}

/**
 * A row of figures: four across on a wide screen, two on a tablet, one on a phone, inside one thin box split by lines
 * (the new look, docs/design-system/components/Figure). `columns={1}` stands them one under another at every width, for
 * boxes down the side of a part: the SEO Report's summary, its four boxes down the right of Ask Hakken's words (Anthony,
 * 7 December 2026: "move the hero boxes to a second column in that summary down the right hand side"). `columns={5}` for
 * the site audit's five boxes.
 */
export function FigureRow({ children, columns = 4 }: { children: ReactNode; columns?: 1 | 2 | 3 | 4 | 5 }) {
  return (
    <InRow.Provider value={columns}>
      <div data-part="figures" className={cn("grid grid-cols-1 border-l border-t border-line", columns !== 1 && "sm:grid-cols-2", columns === 5 ? "xl:grid-cols-5" : columns === 4 ? "xl:grid-cols-4" : columns === 3 ? "xl:grid-cols-3" : "")}>
        {children}
      </div>
    </InRow.Provider>
  );
}
