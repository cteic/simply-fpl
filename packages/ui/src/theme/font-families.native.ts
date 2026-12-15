/**
 * Font families for React Native. Tamagui swaps in a weight's face only when
 * the text sets a fontWeight. Text with no weight used the family as given,
 * and iOS cannot load a CSS stack like "DM Mono, ui-monospace", so it drew
 * the system font. Naming the regular face here makes unweighted text use
 * DM Sans and DM Mono too. The app registers these names with useFonts.
 */
export const FONT_FAMILIES = {
  body: 'DMSans-Regular',
  mono: 'DMMono-Regular',
} as const;
