/**
 * The address values a Topics screen opens on: a figure box or a link narrows the list it opens (`?show=LEAD`,
 * `?place=top`, `?you=missing`, `?reach=deep`), names the website, page or keyword it's about, and the screen's tick
 * menus start from them. A screen keyed on these starts again when a link opens it differently.
 *
 * Never the whole address: the table's own search, sort and page live there too (`q`, `sort`, `dir`, `page`, `rows`),
 * and a screen keyed on them was rebuilt on every keystroke, losing what was typed and the ticks chosen.
 */
const OPENING_KEYS = ["show", "place", "you", "reach", "host", "path", "site", "k"] as const;

export function openingKey(params: { get(key: string): string | null }): string {
  return OPENING_KEYS.map((key) => `${key}=${params.get(key) ?? ""}`).join("&");
}
