/**
 * What a box's (i) holds, by the box's name: what its number means and what its change is set against
 * (docs/design-system/components/Figure). Under the number there's only the move, so a test reads the rest here.
 */
export function figureAbout(label: string, within: ParentNode = document): string {
  const about = [...within.querySelectorAll<HTMLElement>("[data-figure-about]")].find((box) => box.dataset.name === label);
  if (!about) throw new Error(`No box named "${label}" has an (i).`);
  return (about.textContent ?? "").replace(/\s+/g, " ").trim();
}
