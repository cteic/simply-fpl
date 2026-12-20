import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { beforeAll, expect } from 'vitest';

import { buildRivalProfile, currentSquad, predictCaptain } from './rival-profile';
import type { RivalArchive } from './test/rival-archive';
import { bootstrapBefore, fixturesFor, loadRivalArchive, seasonBefore } from './test/rival-archive';

const feature = await loadFeature('./rival-profile-backtest.feature');

const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const FIRST_GAMEWEEK = 6;
const LAST_GAMEWEEK = 38;
/**
 * Reading and gunzipping the archive takes about 1s locally and over 5s on a
 * loaded CI runner, past Vitest's 5s per-test default. It runs once, in a hook
 * with its own budget, so no scenario step carries the I/O.
 */
const ARCHIVE_LOAD_TIMEOUT_MS = 60_000;

let loadedArchive: RivalArchive | undefined;

beforeAll(() => {
  loadedArchive = loadRivalArchive(REPO_ROOT);
}, ARCHIVE_LOAD_TIMEOUT_MS);

function requireArchive(): RivalArchive {
  if (loadedArchive === undefined) throw new Error('the rival archive did not load');
  return loadedArchive;
}

interface BacktestResult {
  samples: number;
  expectedSamples: number;
  rule: number;
  mostCaptained: number;
  mostCaptainedPreviousWeek: number;
  repeat: number;
}

interface Tally {
  samples: number;
  expectedSamples: number;
  ruleHits: number;
  mostCaptainedHits: number;
  mostCaptainedPreviousHits: number;
  repeatHits: number;
}

function countHit(isHit: boolean): number {
  return isHit ? 1 : 0;
}

function runBacktest(archive: RivalArchive): BacktestResult {
  const tally: Tally = {
    samples: 0,
    expectedSamples: 0,
    ruleHits: 0,
    mostCaptainedHits: 0,
    mostCaptainedPreviousHits: 0,
    repeatHits: 0,
  };

  for (let event = FIRST_GAMEWEEK; event <= LAST_GAMEWEEK; event += 1) {
    const bootstrap = bootstrapBefore(archive, event);
    const fixtures = fixturesFor(archive, event);
    const mostCaptained = archive.mostCaptainedByEvent.get(event);
    const mostCaptainedPrevious = archive.mostCaptainedByEvent.get(event - 1);

    for (const manager of archive.managers) {
      const actual = manager.picksByEvent[event]?.picks.find((pick) => pick.is_captain)?.element;
      if (actual === undefined) continue;
      tally.expectedSamples += 1;

      const known = seasonBefore(manager, event);
      const squad = currentSquad(known).map((pick) => pick.element);
      if (squad.length === 0) continue;
      tally.samples += 1;

      const profile = buildRivalProfile(known, bootstrap);
      const call = predictCaptain(profile, squad, { bootstrap, fixtures });
      tally.ruleHits += countHit(call.element === actual);
      tally.mostCaptainedHits += countHit(mostCaptained === actual);
      tally.mostCaptainedPreviousHits += countHit(mostCaptainedPrevious === actual);
      tally.repeatHits += countHit(profile.lastCaptain === actual);
    }
  }

  return {
    samples: tally.samples,
    expectedSamples: tally.expectedSamples,
    rule: tally.ruleHits / tally.samples,
    mostCaptained: tally.mostCaptainedHits / tally.samples,
    mostCaptainedPreviousWeek: tally.mostCaptainedPreviousHits / tally.samples,
    repeat: tally.repeatHits / tally.samples,
  };
}

function percent(value: number): string {
  return `${(value * 100).toFixed(1)}%`;
}

describeFeature(feature, ({ Scenario }) => {
  Scenario(
    'The captain rule is measured against both baselines on the archived league',
    ({ Given, When, Then, And }) => {
      let archive: RivalArchive;
      let result: BacktestResult;

      Given('the archived 2025-26 season for league 99000001', () => {
        archive = requireArchive();
        expect(archive.managers.length).toBeGreaterThan(0);
      });

      When(
        "I predict every manager's captain for every gameweek from 6 using earlier gameweeks only",
        () => {
          result = runBacktest(archive);
        }
      );

      Then('every manager and gameweek with archived picks is scored', () => {
        expect(result.samples).toBeGreaterThan(0);
        expect(result.samples).toBe(result.expectedSamples);
      });

      And(
        'top-1 accuracy is printed for the rule, the most-captained baseline and the repeat baseline',
        () => {
          for (const accuracy of [result.rule, result.mostCaptained, result.repeat]) {
            expect(accuracy).toBeGreaterThanOrEqual(0);
            expect(accuracy).toBeLessThanOrEqual(1);
          }
          process.stdout.write(
            [
              `Captain backtest: league 99000001, GW${FIRST_GAMEWEEK}-${LAST_GAMEWEEK}, ${result.samples} manager-gameweeks`,
              `  rule (RFC 008 5.2): ${percent(result.rule)}`,
              `  most-captained baseline: ${percent(result.mostCaptained)}`,
              `  repeat baseline: ${percent(result.repeat)}`,
              `  previous gameweek's most-captained (no hindsight): ${percent(result.mostCaptainedPreviousWeek)}`,
            ].join('\n') + '\n'
          );
        }
      );
    }
  );
});
