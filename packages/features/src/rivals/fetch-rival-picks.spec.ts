import { describe, expect, it, vi } from 'vitest';

import type { FplEntryGameweekPicks } from '@simplyfpl/types';

import { fetchRivalPicks, type RivalPicksClient } from './use-rival-picks';

const PICKS: FplEntryGameweekPicks = {
  active_chip: null,
  automatic_subs: [],
  entry_history: {
    event: 16,
    points: 50,
    total_points: 900,
    rank: 1000,
    rank_sort: 1000,
    overall_rank: 500000,
    event_transfers: 0,
    event_transfers_cost: 0,
    points_on_bench: 5,
  },
  picks: [],
};

function makeClient(): RivalPicksClient {
  return {
    getEntryPicks: vi.fn(() => Promise.resolve(PICKS)),
  };
}

describe('fetchRivalPicks', () => {
  it('reads the warmed fixed picks while the gameweek is live', async () => {
    const client = makeClient();
    await fetchRivalPicks(client, { entryId: 42, gw: 16, isGwFinished: false });
    expect(client.getEntryPicks).toHaveBeenCalledWith(42, 16, { fixed: true });
  });

  it('reads the live picks once the gameweek finishes, so automatic subs show', async () => {
    const client = makeClient();
    await fetchRivalPicks(client, { entryId: 42, gw: 16, isGwFinished: true });
    expect(client.getEntryPicks).toHaveBeenCalledWith(42, 16, { fixed: false });
  });
});
