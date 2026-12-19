/**
 * How a navigation list marks the page being read: a faint wash with a thin
 * 2px cream bar on its left, the label in full colour at medium weight. The
 * new look (docs/design-system/components/SidebarNavigation): on 17 December
 * 2026 Anthony chose Way 1's menu ("I prefer this primary menu"), which marks
 * the page with a thin bar rather than a solid block.
 *
 * Shared by the sidebar's items and the Sites side menu, so both mark "you are
 * here" the same way. Anthony, 2026-09-25, of the Sites menu's orange edge:
 * "not consistent with the rest of platform".
 */
export const NAV_ACTIVE_PILL = "bg-foreground/[0.06] shadow-[inset_2px_0_0_var(--color-brand)]";

/** The label of the page being read, and of every other page, in a navigation list. */
export const NAV_ACTIVE_TEXT = "text-foreground font-medium";
export const NAV_IDLE_TEXT = "text-secondary hover:text-foreground";
