import { formatDate } from "@/src/lib/dates";

/**
 * A calendar day an Admin → Content record keeps ("2026-09-18"), in the
 * reader's own date format. Read at midday UTC so no timezone moves it to the
 * day before or after. Shared by Google updates and the Library.
 */
export const formatContentDay = (day: string) => formatDate(`${day}T12:00:00Z`);

/** A month an Admin → Content record keeps ("2026-12"), as "December 2026" in the reader's own format. */
export const formatContentMonth = (month: string) => formatDate(`${month}-15T12:00:00Z`, { options: { month: "long", year: "numeric" } });
