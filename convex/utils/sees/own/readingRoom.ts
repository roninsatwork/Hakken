import type { OwnFound, Row } from "./shared";

/**
 * The Reading room's two pages' own rules (advice-in-ask-hakken-2026-12-12.md, question 5): a News story and a Helpful
 * content article hold no website's figures, so there's nothing for code to find on them, on any day. Their eye writes what the
 * story means for the company's own website when it's pressed (`seesAdvice.ts`), never a finding. Listed with
 * `general: false`, so the general rules never read a story's rollout days as a figure that moved.
 */
const nothingToFind = (_data: Row): OwnFound[] => [];

export const READING_ROOM_OWN: Readonly<Record<string, { general: boolean; find: (data: Row) => OwnFound[] }>> = {
  "readingRoom.story": { general: false, find: nothingToFind },
  "readingRoom.article": { general: false, find: nothingToFind },
};
