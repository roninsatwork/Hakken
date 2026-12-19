import { useTranslations } from "next-intl";
import { NEVER_TICKED } from "@/convex/utils/analyticsEvents";
import { useEventName } from "./useEventName";
import type { AnalyticsStatus } from "./useAnalytics";

type Connection = NonNullable<AnalyticsStatus["connection"]>;
type HeldEvent = NonNullable<Connection["events"]>[number];

/**
 * What's worth knowing about an event, or null: another event that counts the same thing, an event that never happens,
 * one never ticked unless chosen, or one Google Analytics doesn't mark as a key event. Said beside the event on
 * Connection until 17 December 2026, and on the event's own page since (Seven tables made lean: the column came off
 * Connection's table). `counted` is the tick as it stands, a change not yet saved included.
 */
export function useEventNote(connection: Connection | null | undefined): (event: HeldEvent, counted?: boolean) => string | null {
  const t = useTranslations("googleAnalytics.counts");
  const nameOf = useEventName();
  const never = connection?.health?.checks.find((check) => check.check === "NEVER_HAPPENS" && !check.passing);
  const quiet = new Set(never?.names ?? []);
  return (event, counted = event.counted) => {
    const copy = connection?.copies.find((pair) => pair.eventName === event.eventName || pair.of === event.eventName);
    if (copy) {
      const other = copy.eventName === event.eventName ? copy.of : copy.eventName;
      return NEVER_TICKED.has(other) ? t("notes.isReally", { other: nameOf(other) }) : t("notes.same", { other: nameOf(other) });
    }
    if (quiet.has(event.eventName)) return never?.count === 365 ? t("notes.quietYear") : t("notes.quiet");
    if (NEVER_TICKED.has(event.eventName) && !counted) return t("notes.neverTicked");
    if (event.keyEvent === false) return t("notes.notKeyEvent");
    return null;
  };
}

/** The note for the event named, as its own page shows it under its title. */
export function useEventNoteFor(status: AnalyticsStatus | null | undefined, eventName: string): string | null {
  const noteOf = useEventNote(status?.connection);
  const event = status?.connection?.events?.find((one) => one.eventName === eventName);
  return event ? noteOf(event) : null;
}
