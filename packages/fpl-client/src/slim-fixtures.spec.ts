import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect } from 'vitest';

import type { FplFixture } from '@simplyfpl/types';

import { buildSlimFixtures } from './slim-fixtures';

const feature = await loadFeature('./slim-fixtures.feature');

const FIXTURE_FIELDS = [
  'id',
  'event',
  'started',
  'finished',
  'finished_provisional',
  'kickoff_time',
  'team_h',
  'team_a',
  'team_h_score',
  'team_a_score',
  'team_h_difficulty',
  'team_a_difficulty',
];

const IN_PLAY_FIXTURE_FIELDS = [...FIXTURE_FIELDS, 'stats'];

function makeRawFixtures(over: Partial<FplFixture> = {}): FplFixture[] {
  const raw: FplFixture & Record<string, unknown> = {
    id: 7,
    event: 21,
    started: true,
    finished: false,
    finished_provisional: false,
    kickoff_time: '2026-01-01T15:00:00Z',
    team_h: 1,
    team_a: 2,
    team_h_score: 1,
    team_a_score: 0,
    team_h_difficulty: 3,
    team_a_difficulty: 4,
    code: 2444470,
    pulse_id: 115827,
    minutes: 67,
    provisional_start_time: false,
    stats: [
      { identifier: 'bps', a: [], h: [{ value: 30, element: 1 }] },
      { identifier: 'goals_scored', a: [], h: [{ value: 1, element: 1 }] },
    ],
    ...over,
  };
  return [raw];
}

describeFeature(feature, ({ Scenario }) => {
  Scenario('Slim fixtures drop the per-fixture stats blob', ({ Given, When, Then, And }) => {
    let raw: FplFixture[];
    let slim: FplFixture[];

    Given('a raw fixtures list carrying a stats array', () => {
      raw = makeRawFixtures();
    });

    When('the worker slims the fixtures', () => {
      slim = buildSlimFixtures(raw);
    });

    Then('each fixture exposes exactly the declared FplFixture fields', () => {
      expect(Object.keys(slim[0] ?? {}).sort()).toEqual([...IN_PLAY_FIXTURE_FIELDS].sort());
    });

    And('the FDR, kickoff and result fields keep their real values', () => {
      const fixture = slim[0];
      expect(fixture?.event).toBe(21);
      expect(fixture?.started).toBe(true);
      expect(fixture?.kickoff_time).toBe('2026-01-01T15:00:00Z');
      expect(fixture?.team_h).toBe(1);
      expect(fixture?.team_a).toBe(2);
      expect(fixture?.team_h_difficulty).toBe(3);
      expect(fixture?.team_a_difficulty).toBe(4);
    });

    And('the heavy upstream-only fields are dropped', () => {
      const keys = Object.keys(slim[0] ?? {});
      expect(keys).not.toContain('code');
      expect(keys).not.toContain('pulse_id');
      expect(keys).not.toContain('minutes');
    });

    And('a fixture in play keeps only the bps list of its stats', () => {
      expect(slim[0]?.stats).toEqual([
        { identifier: 'bps', a: [], h: [{ value: 30, element: 1 }] },
      ]);
    });
  });

  Scenario('A fixture that is not in play carries no stats at all', ({ Given, When, Then }) => {
    let raw: FplFixture[];
    let slim: FplFixture[];

    Given(
      'raw fixtures that are unstarted, provisionally finished and finished, each with a stats array',
      () => {
        raw = [
          ...makeRawFixtures({ started: false }),
          ...makeRawFixtures({ finished_provisional: true }),
          ...makeRawFixtures({ finished: true, finished_provisional: true }),
        ];
      }
    );

    When('the worker slims the fixtures', () => {
      slim = buildSlimFixtures(raw);
    });

    Then('each of them exposes exactly the declared fields without stats', () => {
      expect(slim).toHaveLength(3);
      for (const fixture of slim) {
        expect(Object.keys(fixture).sort()).toEqual([...FIXTURE_FIELDS].sort());
      }
    });
  });

  Scenario('Malformed bps entries are dropped', ({ Given, When, Then }) => {
    let raw: FplFixture[];
    let slim: FplFixture[];

    Given('a raw fixture in play whose bps list holds malformed entries', () => {
      const untrusted: unknown = JSON.parse(
        JSON.stringify([
          {
            ...makeRawFixtures()[0],
            stats: [
              {
                identifier: 'bps',
                a: 'not a list',
                h: [{ value: 30, element: 1, extra: true }, { value: '12', element: 2 }, null],
              },
            ],
          },
        ])
      );
      if (!Array.isArray(untrusted)) throw new Error('expected a fixtures array');
      raw = untrusted;
    });

    When('the worker slims the fixtures', () => {
      slim = buildSlimFixtures(raw);
    });

    Then('only the well-formed entries are kept', () => {
      expect(slim[0]?.stats).toEqual([
        { identifier: 'bps', a: [], h: [{ value: 30, element: 1 }] },
      ]);
    });
  });
});
