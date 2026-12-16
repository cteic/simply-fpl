/** Horizontal padding on every league table row. */
export const ROW_PADDING_X = 16;

/** Width of the brand accent bar on the manager's own row. */
export const YOU_ACCENT_WIDTH = 3;

/**
 * The manager's own row draws an accent bar on its left edge. Taking the
 * bar's width off the left padding keeps its rank in line with every other
 * row; adding it on top pushed the YOU row 3pt to the right.
 */
export const YOU_ROW_INSET = {
  borderLeftWidth: YOU_ACCENT_WIDTH,
  paddingLeft: ROW_PADDING_X - YOU_ACCENT_WIDTH,
} as const;
