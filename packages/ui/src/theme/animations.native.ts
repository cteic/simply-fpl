import { createAnimations } from '@tamagui/animations-react-native';

export const animations = createAnimations({
  fast: {
    type: 'timing',
    duration: 120,
  },
  medium: {
    type: 'timing',
    duration: 250,
  },
  slow: {
    type: 'timing',
    duration: 350,
  },
  // For progress bars and rank counter — 1.2s, ease-out cubic
  bar: {
    type: 'timing',
    duration: 1200,
  },
  // Ambient loop indicators (live freshness "•") — per-leg fade; cycle via opacity state toggle
  pulse: {
    type: 'timing',
    duration: 1500,
  },
});
