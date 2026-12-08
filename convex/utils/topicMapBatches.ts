/**
 * Topical Authority's run (`topicMapRun.ts`): the small helpers its steps share for taking lists a part at a time, moved
 * here on 8 December 2026 to keep that file under the backend's size ceiling.
 */

/** A website's address without "www." and in lower case, so one website's two spellings meet. */
export const bareHost = (host: string) => host.replace(/^www\./, "").toLowerCase();

/** Addresses in turn by website, so the checks at any moment are spread over every tracked website. */
export function byWebsiteInTurn(urls: readonly string[]): string[] {
  const byHost = new Map<string, string[]>();
  for (const url of urls) {
    let host = url;
    try {
      host = bareHost(new URL(url).hostname);
    } catch {
      // An address that isn't one waits in a list of its own.
    }
    byHost.set(host, [...(byHost.get(host) ?? []), url]);
  }
  const lists = [...byHost.values()];
  const out: string[] = [];
  for (let at = 0; out.length < urls.length; at += 1) for (const list of lists) if (list[at]) out.push(list[at] as string);
  return out;
}

/** Lookups sent to one query at a time. */
const LOOKUP_BATCH = 200;

export async function inBatches<T, R>(items: readonly T[], read: (batch: T[]) => Promise<R[]>): Promise<R[]> {
  const out: R[] = [];
  for (let at = 0; at < items.length; at += LOOKUP_BATCH) out.push(...await read(items.slice(at, at + LOOKUP_BATCH)));
  return out;
}

/**
 * Lookups of pages read, a batch at a time: a page read is a big row, so a lookup stops once it has read as much as one
 * query may and says how many it `checked`, and the next batch starts from there.
 */
export async function inReadBatches<T, R>(items: readonly T[], read: (batch: T[]) => Promise<{ rows: R[]; checked: number }>): Promise<R[]> {
  const out: R[] = [];
  for (let at = 0; at < items.length;) {
    const part = await read(items.slice(at, at + LOOKUP_BATCH));
    out.push(...part.rows);
    at += Math.max(1, part.checked);
  }
  return out;
}
