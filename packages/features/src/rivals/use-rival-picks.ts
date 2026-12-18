import { useQueries } from '@tanstack/react-query';

import { fplClient } from '@simplyfpl/fpl-client';
import type { FplEntryGameweekPicks } from '@simplyfpl/types';

interface PicksQueryResult {
  status: 'pending' | 'error' | 'success';
  data: FplEntryGameweekPicks | undefined;
  error: unknown;
}

export function partitionResults(
  results: PicksQueryResult[],
  entryIds: number[]
): { data: Map<number, FplEntryGameweekPicks>; errors: Map<number, Error> } {
  const data = new Map<number, FplEntryGameweekPicks>();
  const errors = new Map<number, Error>();

  results.forEach((result, i) => {
    const entryId = entryIds[i];
    if (entryId === undefined) return;
    if (result.status === 'success' && result.data !== undefined) {
      data.set(entryId, result.data);
    } else if (result.status === 'error') {
      errors.set(
        entryId,
        result.error instanceof Error ? result.error : new Error(String(result.error))
      );
    }
  });

  return { data, errors };
}

export type RivalPicksClient = Pick<typeof fplClient, 'getEntryPicks'>;

/**
 * The rivals board reads only picks, captaincy, chip and transfer cost. Those
 * are fixed while a gameweek is live, so it reads the worker's warmed copy.
 * Once the gameweek finishes FPL applies automatic substitutions, which change
 * multipliers, so it reads the live picks response instead.
 */
export function fetchRivalPicks(
  client: RivalPicksClient,
  { entryId, gw, isGwFinished }: { entryId: number; gw: number; isGwFinished: boolean }
): Promise<FplEntryGameweekPicks> {
  return client.getEntryPicks(entryId, gw, { fixed: !isGwFinished });
}

export function useRivalPicks(
  entryIds: number[],
  gw: number | null,
  isGwFinished: boolean
): { data: Map<number, FplEntryGameweekPicks>; isLoading: boolean; errors: Map<number, Error> } {
  const results = useQueries({
    queries: entryIds.map((entryId) => ({
      queryKey: ['rival-picks', entryId, gw, isGwFinished],
      queryFn: () => fetchRivalPicks(fplClient, { entryId, gw: gw ?? 0, isGwFinished }),
      enabled: gw !== null,
      refetchInterval: 60_000,
    })),
  });

  const { data, errors } = partitionResults(results, entryIds);
  const isLoading = results.length > 0 && results.every((r) => r.isLoading);

  return { data, isLoading, errors };
}
