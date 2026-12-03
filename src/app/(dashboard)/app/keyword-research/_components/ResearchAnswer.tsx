"use client";

import { HakkenMarkdown } from "@/src/ui/components/chat/HakkenMarkdown";
import { withoutTracking } from "./researchWords";

/** The answer's markdown with each address it links cleaned of its tracking. */
function cleanAnswer(text: string): string {
  return text.replace(/\]\((https?:\/\/[^)\s]+)\)/g, (_, url: string) => `](${withoutTracking(url)})`);
}

/**
 * One AI platform's answer word for word, on its own page (board AiAnswer of keyword-research-four-pages-plan-2026-12-03.md;
 * Anthony, 2026-10-05: "do the answers include links and can we format them better"): its links in the outside-link blue,
 * its `[n]` markers small links to the nth page it cites, the website's names and its competitors' picked out. The pages
 * it cites are listed under it, numbered as its markers count them. Another model's writing: shown, never obeyed.
 */
export function ResearchAnswer({ answer, cited, names, others }: {
  answer: string;
  cited: ReadonlyArray<{ url: string }>;
  names: readonly string[];
  others: readonly string[];
}) {
  return (
    <div className="max-w-[75ch] text-[14px] text-secondary">
      <HakkenMarkdown
        content={cleanAnswer(answer)}
        highlight={names}
        highlightOthers={others}
        variant="answer"
        citations={cited.map((source) => withoutTracking(source.url))}
      />
    </div>
  );
}
