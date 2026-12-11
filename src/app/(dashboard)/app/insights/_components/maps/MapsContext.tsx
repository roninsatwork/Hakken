"use client";

import { createContext, useContext, useMemo, type ReactNode } from "react";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { mapsModel, type MapsHome, type MapsModel } from "./mapsModel";

type Maps = { siteId: Id<"companyWebsites">; home: MapsHome | null; model: MapsModel | null; loading: boolean };

const MapsContext = createContext<Maps | null>(null);

/** A website's newest map, read once for every Topical Maps page under it. Null model while it has none. */
export function MapsProvider({ siteId, children }: { siteId: Id<"companyWebsites">; children: ReactNode }) {
  const home = useQuery(api.topicalMapScreens.mapHome, { siteId });
  const value = useMemo<Maps>(() => ({ siteId, home: home ?? null, model: home ? mapsModel(home) : null, loading: home === undefined }), [siteId, home]);
  return <MapsContext.Provider value={value}>{children}</MapsContext.Provider>;
}

export function useMaps(): Maps {
  const maps = useContext(MapsContext);
  if (!maps) throw new Error("useMaps is read inside a website's Topical Maps pages only.");
  return maps;
}
