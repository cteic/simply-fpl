import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';

import { rankForPoints } from '@simplyfpl/fpl-client';
import type { FplEntry } from '@simplyfpl/types';

import { replayFieldAt } from './replay-field';
import type { ReplayFieldState } from './replay-field';
import type { ReplayManifest } from './types';

const feature = await loadFeature('./src/replay/replay-field.feature');

const ENTRY: FplEntry = {
  id: 0,
  name: 'Demo FC',
  player_first_name: 'Demo',
  player_last_name: 'Manager',
  summary_overall_points: 0,
  summary_overall_rank: 0,
  summary_event_points: 0,
  summary_event_rank: null,
};

function manifestWith(
  ranksByGw: ReplayManifest['ranksByGw'],
  rankedCount?: number
): ReplayManifest {
  return {
    season: '2025-26',
    leagueId: 0,
    entryId: 0,
    entry: ENTRY,
    gameweeks: [1, 2],
    ...(rankedCount === undefined ? {} : { rankedCount }),
    ranksByGw,
    generatedAt: 'fixed',
  };
}

describeFeature(feature, (f) => {
  f.Scenario(
    'A bundle without a recorded field falls back to the flat estimate',
    ({ Given, When, Then }) => {
      let manifest: ReplayManifest;
      let state: ReplayFieldState | null = null;

      Given('a manifest with ranks but no field', () => {
        manifest = manifestWith({
          '1': { overall_rank: 400, total_points: 60, points: 60 },
          '2': { overall_rank: 300, total_points: 120, points: 60 },
        });
      });
      When('the field is rebuilt for gameweek 2 at half time', () => {
        state = replayFieldAt({ manifest, gw: 2, progress: 0.5, gwAverage: 50 });
      });
      Then('there is no field to estimate against', () => {
        expect(state).toBeNull();
      });
    }
  );

  f.Scenario('Gameweek 1 starts mid-table', ({ Given, When, Then }) => {
    let manifest: ReplayManifest;
    let state: ReplayFieldState | null = null;

    Given(
      'a manifest whose field after gameweek 1 has a spread of 14 points over 1000 entries',
      () => {
        manifest = manifestWith(
          { '1': { overall_rank: 400, total_points: 60, points: 60, field: { mean: 50, sd: 14 } } },
          1000
        );
      }
    );
    When('the field is rebuilt for gameweek 1 at kickoff', () => {
      state = replayFieldAt({ manifest, gw: 1, progress: 0, gwAverage: 50 });
    });
    Then('the pre-gameweek rank is 500', () => {
      expect(state?.preGwRank).toBe(500);
    });
  });

  f.Scenario(
    "A total below the field's mean still gets a rank inside the field",
    ({ Given, When, Then }) => {
      let manifest: ReplayManifest;
      let state: ReplayFieldState | null = null;

      Given(
        'a manifest whose field after gameweek 1 has a spread of 14 points over 1000 entries',
        () => {
          manifest = manifestWith(
            {
              '1': { overall_rank: 400, total_points: 60, points: 60, field: { mean: 50, sd: 14 } },
            },
            1000
          );
        }
      );
      When('the field is rebuilt for gameweek 1 at kickoff', () => {
        state = replayFieldAt({ manifest, gw: 1, progress: 0, gwAverage: 50 });
      });
      Then('a manager 20 points behind the field ranks between 500 and 1000', () => {
        if (!state) throw new Error('expected a field');
        const rank = rankForPoints(state.curve, state.preGwTotal - 20);
        expect(rank).toBeGreaterThan(500);
        expect(rank).toBeLessThan(1000);
      });
    }
  );
});
