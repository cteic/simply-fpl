import { rivals } from '@simplyfpl/features';
import type {
  FplEntryGameweekPicks,
  FplLeagueStanding,
  FplLiveElement,
  FplPlayer,
  FplTeam,
} from '@simplyfpl/types';
import { Card, DifferentialsPanel, SectionHeader, Text } from '@simplyfpl/ui';
import type { DifferentialPlayer } from '@simplyfpl/ui';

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
  userPicks: FplEntryGameweekPicks | null;
  rivalAbove: FplLeagueStanding | undefined;
  rivalAbovePicks: FplEntryGameweekPicks | undefined;
  lookups: BoardLookups;
}

export function DifferentialsSection({
  userPicks,
  rivalAbove,
  rivalAbovePicks,
  lookups,
}: DifferentialsSectionProps) {
  const differentials =
    userPicks && rivalAbovePicks ? computeDifferentials(userPicks, rivalAbovePicks) : null;

  if (differentials && rivalAbove) {
    return (
      <DifferentialsPanel
        rivalLabel={rivalAbove.player_name}
        yoursOnly={lookupPlayers(lookups, differentials.yoursOnly)}
        theirsOnly={lookupPlayers(lookups, differentials.theirsOnly)}
        captain={{
          yoursName: captainName(lookups.playerLookup, userPicks ?? undefined),
          theirsName: captainName(lookups.playerLookup, rivalAbovePicks),
          same: differentials.captaincyDiff.same,
        }}
      />
    );
  }

  return (
    <Card paddingHorizontal={16} paddingVertical={14}>
      <SectionHeader title="Differentials" />
      <Text fontFamily="$body" fontSize={12} color="$colorMuted" marginTop={6}>
        {rivalAbove
          ? 'Loading rival picks…'
          : "You're top of the rivals window — no manager above to compare against."}
      </Text>
    </Card>
  );
}
