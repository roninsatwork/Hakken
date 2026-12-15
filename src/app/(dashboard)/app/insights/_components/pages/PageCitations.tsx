"use client";

import type { FunctionReturnType } from "convex/server";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { AnswerDetail } from "../../../generative-search/_components/AnswerDetail";
import { useOtherPageHref } from "./pagesHrefs";

/**
 * Generative Search's part of Insights → Pages → a page, in a file of its own: the page draws it only while Generative
 * Search is switched on, and the section gate check (`src/section-gate-drift.test.ts`) holds it to that. The answers
 * table that opens it is the page's own (page.tsx), under the page's header.
 */

type Citation = NonNullable<FunctionReturnType<typeof api.insightsPages.pageDetail>>["citations"]["rows"][number];

/**
 * One answer, opened in its row: read as Generative Search's question pages read it, then drawn by their part. A page
 * it linked to opens that page here, in Insights.
 */
export function AnswerInRow({ siteId, row }: { siteId: Id<"companyWebsites">; row: Citation }) {
  const pageHref = useOtherPageHref();
  const answer = useQuery(api.generativeSearch.generativeAnswer, { siteId, prompt: row.question, pullId: row.pullId });
  return <AnswerDetail siteId={siteId} engine={row.engine} answer={answer} names={{ you: null, rivals: [] }} pageHref={pageHref} />;
}
