import type { useTranslation } from '@simplyfpl/i18n';
import type { LeaguePosition } from '@simplyfpl/types';

export function leagueGaps(
  { above, below }: Pick<LeaguePosition, 'above' | 'below'>,
  t: ReturnType<typeof useTranslation>['t']
): string[] {
  const labels = [];
  if (above) {
    labels.push(
      above.gap === 0 ? t('league_card.level_with', above) : t('league_card.behind', above)
    );
  }
  if (below) {
    labels.push(
      below.gap === 0 ? t('league_card.level_with', below) : t('league_card.clear_of', below)
    );
  }
  return labels;
}
