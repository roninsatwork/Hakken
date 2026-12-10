import type { MutationCtx } from "./_generated/server";
import { prepareMainCountryOf } from "./searchConsoleMainCountry";
import { connectionsPage } from "./searchConsoleSync";

/**
 * Migration `2026-10-06-search-console-home-countries`: each Search Console
 * connection switched to its main home country now, rather than at its next run
 * (`prepareMainCountryOf`; search-console-home-countries-plan.md): its
 * all-countries figures cleared, and the main country's 90 days collected at the
 * Collector's next run.
 */
export async function switchToHomeCountries(ctx: MutationCtx, cursor: string | null, batchSize: number) {
  const page = await connectionsPage(ctx, cursor, Math.min(batchSize, 20));
  let updated = 0;
  for (const connection of page.page) {
    if (connection.clearing) continue;
    if ((await prepareMainCountryOf(ctx, connection)) === "SWITCHING") updated += 1;
  }
  return { cursor: page.continueCursor, isDone: page.isDone, processed: page.page.length, updated };
}
