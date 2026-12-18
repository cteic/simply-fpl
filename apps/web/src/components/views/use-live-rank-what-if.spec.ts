import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';

import type { BonusPrediction, RankForPoints } from '@simplyfpl/fpl-client';

import { simulationInputFor } from './use-live-rank-what-if';
import type { UseLiveRankWhatIfInput } from './use-live-rank-what-if';

const feature = await loadFeature('./use-live-rank-what-if.feature');

describeFeature(feature, (f) => {
  f.Scenario(
    'The simulation gets the live estimator and the live bonus',
    ({ Given, When, Then, And }) => {
      let input: UseLiveRankWhatIfInput;
      let built: ReturnType<typeof simulationInputFor>;
      const rankForPoints: RankForPoints = (points) => ({
        liveRank: 100_000 - points,
        movement: points,
        direction: 'up',
        source: 'official-curve',
      });
      const bonusMap = new Map<number, BonusPrediction>([[7, { bonus: 3, provisional: true }]]);

      Given('a live-rank page with a curve-backed estimator and provisional bonus', () => {
        input = { ready: null, livePoints: 60, avgEntryScore: 50, bonusMap, rankForPoints };
      });
      When('the What if? simulation input is built', () => {
        built = simulationInputFor(input);
      });
      Then('it carries the live-rank estimator', () => {
        expect(built.rankForPoints).toBe(rankForPoints);
      });
      And('it carries the provisional bonus the live points count', () => {
        expect(built.bonusMap).toBe(bonusMap);
      });
    }
  );
});
