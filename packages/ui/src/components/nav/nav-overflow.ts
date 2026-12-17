export interface NavLinkItem {
  label: string;
  href: string;
  active?: boolean;
}

/**
 * How many links the header shows inline before the rest fold into "More".
 * Four links plus the More button fit beside the status pill and the auth
 * button at the 960px page width; six inline links did not.
 */
export const NAV_INLINE_LIMIT = 4;

export interface NavLinkSplit {
  inline: NavLinkItem[];
  overflow: NavLinkItem[];
}

/**
 * Keeps the first links inline, in their given order, and moves the rest to
 * the More menu. When everything fits, overflow is empty and no More button
 * renders, so the header looks exactly as it did before the menu existed.
 */
export function splitNavLinks(
  links: NavLinkItem[],
  limit: number = NAV_INLINE_LIMIT
): NavLinkSplit {
  if (links.length <= limit) return { inline: links, overflow: [] };
  return { inline: links.slice(0, limit), overflow: links.slice(limit) };
}

export type MoreMenuKeyAction = 'close-and-focus-button' | 'none';

/**
 * What a key press inside the More menu does. Escape closes an open menu and
 * hands focus back to the More button. Every other key, Tab included, keeps
 * the browser's default so the menu links stay reachable in tab order.
 */
export function resolveMoreMenuKey(key: string, isOpen: boolean): MoreMenuKeyAction {
  if (isOpen && key === 'Escape') return 'close-and-focus-button';
  return 'none';
}
