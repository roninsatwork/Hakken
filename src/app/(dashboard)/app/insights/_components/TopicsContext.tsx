"use client";

import { createContext, useContext, useMemo, type ReactNode } from "react";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { topicsModel, type TopicsModel } from "./topicsModel";

type Topics = { siteId: Id<"companyWebsites">; model: TopicsModel | null; loading: boolean };

const TopicsContext = createContext<Topics | null>(null);

/** A website's newest topic build, read once for every Topics screen under it. Null model while it has none. */
export function TopicsProvider({ siteId, children }: { siteId: Id<"companyWebsites">; children: ReactNode }) {
  const home = useQuery(api.topicScreens.topicsHome, { siteId });
  const value = useMemo<Topics>(() => ({ siteId, model: home?.build ? topicsModel(home) : null, loading: home === undefined }), [siteId, home]);
  return <TopicsContext.Provider value={value}>{children}</TopicsContext.Provider>;
}

export function useTopics(): Topics {
  const topics = useContext(TopicsContext);
  if (!topics) throw new Error("useTopics is read inside a website's Topics screens only.");
  return topics;
}
