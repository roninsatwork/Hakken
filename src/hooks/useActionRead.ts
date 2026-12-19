"use client";

import { useEffect, useRef, useState } from "react";
import { useAction } from "convex/react";
import { getFunctionName, type FunctionArgs, type FunctionReference, type FunctionReturnType } from "convex/server";
import { readOnly } from "@/src/lib/leaveWarning";

/** What a read that's an action answers on screen: its answer, "FAILED" when it didn't answer, undefined on its way. */
export type ActionRead<Answer> = Answer | "FAILED" | undefined;

/**
 * Something a screen reads through an action rather than a query (Insights → Pages' chart and a page's keywords, read a
 * part at a time on the server), asked when the screen opens and again when what is asked changes, as Search
 * Console's `useLiveAsk` asks. Nothing is asked while `ask` is null. A read, so leaving the page while it's on its way
 * never asks "Leave site?" (`readOnly`).
 */
export function useActionRead<Action extends FunctionReference<"action", "public">>(
  action: Action,
  ask: FunctionArgs<Action> | null,
): ActionRead<FunctionReturnType<Action>> {
  const run = useAction(action);
  // The action by its name: `api.…` gives a new reference each render, which would ask again every render.
  const actionName = getFunctionName(action);
  const runRef = useRef(run);
  useEffect(() => {
    runRef.current = run;
  }, [run]);
  // The ask carried as text, so a new object each render asks nothing new.
  const askKey = ask ? JSON.stringify(ask) : null;
  const [answered, setAnswered] = useState<{ key: string; answer: FunctionReturnType<Action> | "FAILED" } | null>(null);
  useEffect(() => {
    if (!askKey) return;
    let live = true;
    const key = `${actionName}|${askKey}`;
    const call = runRef.current as unknown as (args: FunctionArgs<Action>) => Promise<FunctionReturnType<Action>>;
    void readOnly(call(JSON.parse(askKey) as FunctionArgs<Action>))
      .then((answer): FunctionReturnType<Action> | "FAILED" => answer, (): "FAILED" => "FAILED")
      .then((answer) => {
        if (live) setAnswered({ key, answer });
      });
    return () => {
      live = false;
    };
  }, [actionName, askKey]);
  return askKey && answered?.key === `${actionName}|${askKey}` ? answered.answer : undefined;
}
