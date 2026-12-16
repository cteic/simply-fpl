import Svg, { Circle, Polyline } from 'react-native-svg';
import { useTheme } from 'tamagui';

import { YStack } from '@simplyfpl/ui';

export const SPARKLINE_WIDTH = 400;
export const SPARKLINE_HEIGHT = 20;

interface RankSparklineProps {
  /** SVG polyline points for the manager's real rank after each gameweek. */
  points: string;
  height?: number;
}

// Native equivalent of the web rank-trajectory <svg>. Uses react-native-svg
// rather than a raw <svg> element (which only exists in the DOM).
export function RankSparkline({ points, height = SPARKLINE_HEIGHT }: RankSparklineProps) {
  const theme = useTheme();
  const last = points.split(' ').pop() ?? '';
  const [lastX, lastY] = last.split(',').map(Number);
  return (
    <YStack height={height} marginTop={4}>
      <Svg
        width="100%"
        height="100%"
        viewBox={`0 0 ${SPARKLINE_WIDTH} ${SPARKLINE_HEIGHT}`}
        preserveAspectRatio="none"
      >
        <Polyline
          points={points}
          fill="none"
          stroke={theme.stadiumAccent.val}
          strokeWidth={2.4}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {Number.isFinite(lastX) && Number.isFinite(lastY) ? (
          <Circle
            cx={lastX}
            cy={lastY}
            r={3}
            fill={theme.surface.val}
            stroke={theme.stadiumAccent.val}
            strokeWidth={2}
          />
        ) : null}
      </Svg>
    </YStack>
  );
}
