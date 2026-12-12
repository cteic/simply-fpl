import { colors } from '../../theme/colors';

/**
 * The moving highlight behind every web skeleton. The `sfShimmer` keyframe
 * lives in apps/web/src/app/globals.css.
 */
export const SHIMMER = {
  backgroundImage: `linear-gradient(90deg, ${colors.border} 25%, ${colors.bg} 50%, ${colors.border} 75%)`,
  backgroundSize: '400% 100%',
  animation: 'sfShimmer 1.2s ease-in-out infinite',
} as const;
