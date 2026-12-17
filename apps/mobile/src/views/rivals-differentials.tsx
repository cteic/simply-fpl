import { rivals } from '@simplyfpl/features';
import { useTranslation } from '@simplyfpl/i18n';
import type { FplEntryGameweekPicks, FplLiveElement, FplPlayer, FplTeam } from '@simplyfpl/types';
import { Card, DifferentialsPanel, SectionHeader, Text, YStack } from '@simplyfpl/ui';
import type { DifferentialPlayer } from '@simplyfpl/ui';

import type { DifferentialsPanelState } from '@/views/differentials-panel-state';

const { computeDifferentials } = rivals;

export interface BoardLookups {
  playerLookup: Map<number, FplPlayer> | null;
  teamLookup: Map<number, FplTeam> | null;
  liveLookup: Map<number, FplLiveElement> | null;
}

function lookupPlayer(lookups: BoardLookups, elementId: number): DifferentialPlayer | null {
  const { playerLookup, teamLookup, liveLookup } = lookups;
  if (playerLookup === null || teamLookup === null) return null;
  const player = playerLookup.get(elementId);
  if (!player) return null;
  const team = teamLookup.get(player.team);
  const live = liveLookup?.get(elementId);
  return {
    id: elementId,
    name: player.web_name,
    teamShort: team?.short_name ?? '—',
    livePoints: live?.stats.total_points ?? 0,
  };
}

function lookupPlayers(lookups: BoardLookups, elementIds: number[]): DifferentialPlayer[] {
  return elementIds
    .map((elementId) => lookupPlayer(lookups, elementId))
    .filter((p): p is DifferentialPlayer => p !== null);
}

function captainName(
  playerLookup: BoardLookups['playerLookup'],
  picks: FplEntryGameweekPicks | undefined
): string | null {
  if (!picks || playerLookup === null) return null;
  const cap = picks.picks.find((p) => p.is_captain);
  if (!cap) return null;
  return playerLookup.get(cap.element)?.web_name ?? null;
}

interface DifferentialsSectionProps {
  state: DifferentialsPanelState;
  lookups: BoardLookups;
}

export function DifferentialsSection({ state, lookups }: DifferentialsSectionProps) {
  const { t } = useTranslation();
  if (state.kind === 'compare') {
    const differentials = computeDifferentials(state.userPicks, state.rivalPicks);
    return (
      <YStack>
        <DifferentialsPanel
          rivalLabel={state.rival.player_name}
          yoursOnly={lookupPlayers(lookups, differentials.yoursOnly)}
          theirsOnly={lookupPlayers(lookups, differentials.theirsOnly)}
          captain={{
            yoursName: captainName(lookups.playerLookup, state.userPicks),
            theirsName: captainName(lookups.playerLookup, state.rivalPicks),
            same: differentials.captaincyDiff.same,
          }}
        />
        {state.notice ? (
          <Text fontFamily="$body" fontSize={11} color="$danger" marginTop={4}>
            {state.notice}
          </Text>
        ) : null}
      </YStack>
    );
  }

  return (
    <Card paddingHorizontal={16} paddingVertical={14}>
      <SectionHeader title={t('differentials.section_title')} />
      <Text
        fontFamily="$body"
        fontSize={12}
        color={state.tone === 'danger' ? '$danger' : '$colorMuted'}
        marginTop={6}
      >
        {state.message}
      </Text>
    </Card>
  );
}
