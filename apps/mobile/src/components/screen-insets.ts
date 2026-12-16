export interface ScreenPadding {
  /** Padding on the fixed frame around the scroll view. */
  frameTop: number;
  /** Padding at the top of the scrolling content. */
  contentTop: number;
}

/**
 * Where a screen's top padding goes. With no native header the status bar
 * inset sits on the fixed frame, outside the scroll view, so scrolled
 * content stops under it instead of sliding beneath the clock and battery.
 */
export function screenPadding(topInset: boolean, safeAreaTop: number): ScreenPadding {
  if (topInset) return { frameTop: safeAreaTop, contentTop: 6 };
  return { frameTop: 0, contentTop: 12 };
}
