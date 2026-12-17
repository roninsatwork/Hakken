import type { ReactNode } from "react";
import { SectionBar } from "@/src/ui/components/screens/SectionBar";

/**
 * A section's own title and what it holds, above the part it introduces: a table, a settings card, a list. First drawn
 * for Keyword research's Past lookups and Research lists (`ResearchSection`), shared here when Visibility's Local pages
 * needed the same (discovery-local-reputation-ai-plan.md, D18).
 *
 * Since 17 December 2026 the title is the part's numbered bar, counted down the page with the charts' bars (Anthony:
 * "these section headings need to go into the pages to make a visual separation between the rows"), and its line sits
 * under the bar, as on the "Seven tables made lean" boards.
 */
export function PageSection({ title, description, children }: {
  title: string;
  description?: ReactNode;
  /** Kept for the screens that pass it: the line under the bar sits the same everywhere now. */
  tight?: boolean;
  children: ReactNode;
}) {
  return (
    <section data-part="section" aria-label={title} className="flex flex-col gap-4">
      <SectionBar title={title} description={description} />
      {children}
    </section>
  );
}
