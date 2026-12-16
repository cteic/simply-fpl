import type { FplEntryGameweekPicks, FplLeagueStanding } from '@simplyfpl/types';

export interface DifferentialsTargetInput {
  userEntryId: number;
  userRank: number;
  rivalStandings: FplLeagueStanding[];
  picksMap: Map<number, FplEntryGameweekPicks>;
  picksErrors: Map<number, Error>;
  userPicks: FplEntryGameweekPicks | null;
}

export type DifferentialsTarget =
  | {
      kind: 'compare';
      rival: FplLeagueStanding;
      rivalPicks: FplEntryGameweekPicks;
      userPicks: FplEntryGameweekPicks;
      failedRivals: FplLeagueStanding[];
    }
  | { kind: 'loading'; failedRivals: FplLeagueStanding[] }
  | { kind: 'failed'; ownPicksFailed: boolean; failedRivals: FplLeagueStanding[] }
  | { kind: 'top-of-window'; failedRivals: FplLeagueStanding[] };

function hasFailed(
  entryId: number,
  picksMap: Map<number, FplEntryGameweekPicks>,
  picksErrors: Map<number, Error>
): boolean {
  return picksErrors.has(entryId) && !picksMap.has(entryId);
}

export function selectDifferentialsTarget({
  userEntryId,
  userRank,
  rivalStandings,
  picksMap,
  picksErrors,
  userPicks,
}: DifferentialsTargetInput): DifferentialsTarget {
  const failedRivals = rivalStandings
    .filter((s) => hasFailed(s.entry, picksMap, picksErrors))
    .sort((a, b) => a.rank - b.rank);
  const above = rivalStandings.filter((s) => s.rank < userRank).sort((a, b) => b.rank - a.rank);

  if (above.length === 0) return { kind: 'top-of-window', failedRivals };
  if (userPicks === null && picksErrors.has(userEntryId)) {
    return { kind: 'failed', ownPicksFailed: true, failedRivals };
  }

  const rival = above.find((s) => picksMap.has(s.entry));
  const rivalPicks = rival === undefined ? undefined : picksMap.get(rival.entry);
  if (rival !== undefined && rivalPicks !== undefined) {
    if (userPicks === null) return { kind: 'loading', failedRivals };
    return { kind: 'compare', rival, rivalPicks, userPicks, failedRivals };
  }

  const hasPendingRival = above.some((s) => !hasFailed(s.entry, picksMap, picksErrors));
  if (hasPendingRival) return { kind: 'loading', failedRivals };
  return { kind: 'failed', ownPicksFailed: false, failedRivals };
}
