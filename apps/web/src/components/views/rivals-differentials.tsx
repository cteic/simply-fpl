'use client';

import type { DifferentialsTarget } from '@simplyfpl/features/rivals';
import { t } from '@simplyfpl/i18n';
import type { FplLeagueStanding } from '@simplyfpl/types';
import { Card, DifferentialsPanel, SectionHeader, Text, YStack } from '@simplyfpl/ui';
import type { DifferentialPlayer } from '@simplyfpl/ui';

import { captainName } from './rivals-board-model';
import type { RivalLookups } from './rivals-board-model';

interface RivalsDifferentialsProps {
  target: DifferentialsTarget;
  differentials: { captaincyDiff: { same: boolean } } | null;
  yoursOnly: DifferentialPlayer[];
  theirsOnly: DifferentialPlayer[];
  lookups: RivalLookups;
}

function failedRivalsMessage(failedRivals: FplLeagueStanding[]): string | undefined {
  if (failedRivals.length === 0) return undefined;
  return t('rivals.picks_error_named', {
    names: failedRivals.map((s) => s.player_name).join(', '),
  });
}

function differentialsStatusText(target: DifferentialsTarget): string {
  if (target.kind === 'top-of-window') return t('rivals.top_of_window');
  if (target.kind === 'failed') {
    if (target.ownPicksFailed) return t('rivals.picks_error');
    return failedRivalsMessage(target.failedRivals) ?? t('rivals.picks_error');
  }
  return t('rivals.loading_rival_picks');
}

export function RivalsDifferentials({
  target,
  differentials,
  yoursOnly,
  theirsOnly,
  lookups,
}: RivalsDifferentialsProps) {
  if (target.kind === 'compare' && differentials) {
    const notice = failedRivalsMessage(target.failedRivals);
    return (
      <YStack marginBottom={20}>
        <DifferentialsPanel
          rivalLabel={target.rival.player_name}
          yoursOnly={yoursOnly}
          theirsOnly={theirsOnly}
          captain={{
            yoursName: captainName(target.userPicks, lookups.playerLookup),
            theirsName: captainName(target.rivalPicks, lookups.playerLookup),
            same: differentials.captaincyDiff.same,
          }}
        />
        {notice ? (
          <Text fontFamily="$body" fontSize={11} color="$danger" marginTop={4}>
            {notice}
          </Text>
        ) : null}
      </YStack>
    );
  }
  return (
    <YStack marginBottom={20}>
      <Card paddingHorizontal={16} paddingVertical={14}>
        <SectionHeader title={t('differentials.section_title')} />
        <Text
          fontFamily="$body"
          fontSize={12}
          color={target.kind === 'failed' ? '$danger' : '$colorMuted'}
          marginTop={6}
        >
          {differentialsStatusText(target)}
        </Text>
      </Card>
    </YStack>
  );
}
