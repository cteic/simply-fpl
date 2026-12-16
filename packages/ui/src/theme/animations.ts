import { createAnimations } from '@tamagui/animations-css';

/**
 * Web uses the CSS driver. The React Native driver emits Animated values that
 * React DOM cannot write, so every animatable style on a component with a
 * `transition` (border, radius, background, colour) was dropped on web.
 * Native keeps the React Native driver in animations.native.ts with the same
 * names and durations.
 */
export const animations = createAnimations({
  fast: 'ease-out 120ms',
  medium: 'ease-out 250ms',
  slow: 'ease-out 350ms',
  bar: 'cubic-bezier(0.33, 1, 0.68, 1) 1200ms',
  pulse: 'ease-in-out 1500ms',
});
