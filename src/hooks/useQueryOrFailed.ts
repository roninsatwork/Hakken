"use client";

import { useMemo } from "react";
import { useQueries } from "convex/react";
import { getFunctionName, type FunctionArgs, type FunctionReference, type FunctionReturnType } from "convex/server";

/** A query's answer on screen: its answer, "FAILED" when it threw, undefined on its way. As `ActionRead` for an action. */
export type QueryRead<Answer> = Answer | "FAILED" | undefined;

/**
 * A query read for one part of a screen, where a failure says so in that part rather than taking the whole screen to
 * its error page, as `useQuery` does by throwing (the audit of Insights → Pages → a page's part 07, 18 December 2026:
 * its read failing wiped the boxes, the charts and every other part). `"skip"` reads nothing.
 */
export function useQueryOrFailed<Query extends FunctionReference<"query">>(
  query: Query,
  args: FunctionArgs<Query> | "skip",
): QueryRead<FunctionReturnType<Query>> {
  // The query by its name and the ask as text: `api.…` and the args are new objects each render.
  const name = getFunctionName(query);
  const askKey = args === "skip" ? null : JSON.stringify(args);
  const asked = useMemo(
    () => (askKey === null ? {} : { read: { query, args: JSON.parse(askKey) as FunctionArgs<Query> } }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the query by its name, so a new reference asks nothing new
    [name, askKey],
  );
  const answer = useQueries(asked as Parameters<typeof useQueries>[0]).read as FunctionReturnType<Query> | Error | undefined;
  return answer instanceof Error ? "FAILED" : answer;
}
