"use client";

import { createContext, useContext } from "react";
import { generativeTrackedAddPath, generativeTrackedChangePath, generativeTrackedPath } from "@/convex/utils/generativeSearchPaths";

/**
 * Whether a website's tracked lists are open inside its Settings (Anthony, 5 December 2026, of Settings' side menu: "we
 * need to stay inside the section and not move outside of it", "all pages need to be inside it", then "copy them, don't
 * move them … ensure people can also have it where you put it"). Tracked searches, Tracked websites and Tracked
 * questions are Visibility's and Generative Search's pages, and stay there. Settings → Your websites → a website draws
 * the same pages inside its own side menu, where this is true: every link on them stays in Settings, the eye isn't
 * drawn, as Settings has none, and a row doesn't open a page in another section.
 */
export const TrackingInSettingsContext = createContext(false);

/** True on the copy of a tracked page inside a website's Settings. */
export function useTrackingInSettings(): boolean {
  return useContext(TrackingInSettingsContext);
}

/** Where each tracked page and its add, track, move and change pages are, in whichever section the page is open. */
export type TrackingPaths = {
  inSettings: boolean;
  searches: string;
  addSearch: string;
  websites: string;
  trackWebsite: string;
  moveWebsite: string;
  questions: string;
  addQuestion: string;
  changeQuestion: (question: string) => string;
};

/** A website's Settings' own address for a tracked page: `/app/settings/websites/<site>/tracked-searches`. */
export function settingsTrackingPath(siteId: string, page: "searches" | "websites" | "questions"): string {
  return `/app/settings/websites/${siteId}/tracked-${page}`;
}

export function useTrackingPaths(siteId: string): TrackingPaths {
  const inSettings = useTrackingInSettings();
  if (inSettings) {
    const searches = settingsTrackingPath(siteId, "searches");
    const websites = settingsTrackingPath(siteId, "websites");
    const questions = settingsTrackingPath(siteId, "questions");
    return {
      inSettings,
      searches,
      addSearch: `${searches}/add`,
      websites,
      trackWebsite: `${websites}/track`,
      moveWebsite: `${websites}/move`,
      questions,
      addQuestion: `${questions}/add`,
      changeQuestion: (question) => `${questions}/change?question=${encodeURIComponent(question)}`,
    };
  }
  const searches = `/app/sites/${siteId}/keywords/tracked`;
  const websites = `/app/sites/${siteId}/competitors`;
  return {
    inSettings,
    searches,
    addSearch: `${searches}/add`,
    websites,
    trackWebsite: `${websites}/track`,
    moveWebsite: `${websites}/move`,
    questions: generativeTrackedPath(siteId),
    addQuestion: generativeTrackedAddPath(siteId),
    changeQuestion: (question) => generativeTrackedChangePath(siteId, question),
  };
}
