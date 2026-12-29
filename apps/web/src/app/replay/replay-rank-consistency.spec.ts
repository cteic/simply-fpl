import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describeFeature, loadFeature } from '@amiceli/vitest-cucumber';
import { expect, it } from 'vitest';

import { replay } from '@simplyfpl/features';
import { predictBonusPoints } from '@simplyfpl/fpl-client';
import type { LiveRankEstimate } from '@simplyfpl/fpl-client';
import type { FplBootstrapStatic } from '@simplyfpl/types';

import { derivePoints } from '@/components/views/live-rank-derive';
import { toLiveRankReady } from '@/components/views/live-rank-types';

const feature = await loadFeature('./replay-rank-consistency.feature');

const REPO_ROOT = resolve(__dirname, '../../../../..');
const BUNDLE_DIR = join(REPO_ROOT, 'apps/web/public/replay/2025-26');

interface ReplayFrame {
  gw: number;
  progress: number;
  preGwRank: number | undefined;
  headlineRank: number | undefined;
  postSubsRank: number | undefined;
  livePoints: number;
  postSubsPoints: number;
  /** What if?'s price for the post-subs points. */
  pricedPostSubs: LiveRankEstimate | null | undefined;
}

function readJson(file: string): unknown {
  return JSON.parse(readFileSync(join(BUNDLE_DIR, file), 'utf8'));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isManifest(value: unknown): value is replay.ReplayManifest {
  return (
    isRecord(value) &&
    Array.isArray(value.gameweeks) &&
    isRecord(value.ranksByGw) &&
    isRecord(value.entry)
  );
}

function isBootstrap(value: unknown): value is FplBootstrapStatic {
  return isRecord(value) && Array.isArray(value.events) && Array.isArray(value.elements);
}

function isGameweekFile(value: unknown): value is replay.ReplayGameweekFile {
  return (
    isRecord(value) &&
    typeof value.gw === 'number' &&
    isRecord(value.picks) &&
    isRecord(value.live) &&
    Array.isArray(value.fixtures)
  );
}

function loadBundle(): replay.ReplayBundle {
  const manifest = readJson('manifest.json');
  const bootstrap = readJson('bootstrap.json');
  if (!isManifest(manifest) || !isBootstrap(bootstrap)) {
    throw new Error('replay bundle is missing its manifest or bootstrap');
  }
  const byGw = new Map<number, replay.ReplayGameweekFile>();
  for (const gw of manifest.gameweeks) {
    const file = readJson(`gw${gw}.json`);
    if (!isGameweekFile(file)) throw new Error(`gw${gw}.json is not a gameweek file`);
    byGw.set(gw, file);
  }
  return { manifest, bootstrap, byGw };
}

function frameAt(bundle: replay.ReplayBundle, gw: number, progress: number): ReplayFrame {
  const base = replay.createReplayClock({ startGw: 1, endGw: 38 });
  const clock = { ...base, gw, positionInGwMs: base.gwDurationMs * progress };
  const data = replay.buildReplayLiveRankData({ bundle, clock });
  const ready = toLiveRankReady(data.snapshot, data.liveGw);
  const points = derivePoints({
    ready,
    fixtures: data.fixtures,
    bootstrap: bundle.bootstrap,
    currentGw: gw,
    subsMode: 'post',
  });
  return {
    gw,
    progress,
    preGwRank: data.snapshot?.entry.summary_overall_rank,
    headlineRank: data.estimate?.liveRank,
    postSubsRank: data.postSubsEstimate?.liveRank,
    livePoints: points.livePoints,
    postSubsPoints: points.postSubsPoints,
    pricedPostSubs: data.rankForPoints?.(points.postSubsPoints),
  };
}

function settledRow(bundle: replay.ReplayBundle, gw: number): replay.ReplayManifestRankRow {
  const row = bundle.manifest.ranksByGw[String(gw)];
  if (!row) throw new Error(`manifest has no row for GW${gw}`);
  return row;
}

it('replay projects bonus only after the simulated match reaches 20 minutes', () => {
  const bundle = loadBundle();
  const base = replay.createReplayClock({ startGw: 1, endGw: 38 });
  const bonusCountAt = (progress: number): number => {
    const clock = { ...base, positionInGwMs: base.gwDurationMs * progress };
    const { liveGw, fixtures } = replay.buildReplayLiveRankData({ bundle, clock });
    if (!liveGw || !fixtures) throw new Error('replay frame not ready');
    return predictBonusPoints(liveGw, fixtures, bundle.bootstrap).size;
  };

  expect(bonusCountAt(0.2)).toBe(0);
  expect(bonusCountAt(0.25)).toBeGreaterThan(0);
});

it('replay gives a double gameweek match 20 minutes once a quarter of it has played', () => {
  const bundle = loadBundle();
  const gw = 33;
  // Every player in fixture 332 also played a second match that gameweek, so
  // only that fixture's own minutes can open the projected bonus gate.
  const fixtureId = 332;
  const base = replay.createReplayClock({ startGw: 1, endGw: 38 });
  const longestMinutesInFixture = (progress: number): number => {
    const clock = { ...base, gw, positionInGwMs: base.gwDurationMs * progress };
    const { liveGw } = replay.buildReplayLiveRankData({ bundle, clock });
    if (!liveGw) throw new Error('replay frame not ready');
    return Math.max(
      0,
      ...liveGw.elements.flatMap((el) =>
        el.explain
          .filter((x) => x.fixture === fixtureId)
          .flatMap((x) => x.stats.filter((s) => s.identifier === 'minutes').map((s) => s.value))
      )
    );
  };

  expect(longestMinutesInFixture(0.2)).toBeLessThan(20);
  expect(longestMinutesInFixture(0.25)).toBeGreaterThanOrEqual(20);
  expect(longestMinutesInFixture(0.9)).toBeLessThanOrEqual(90);
});

it('replay ranks projected bonus on the bps of each match, on the replay clock', () => {
  const bundle = loadBundle();
  const base = replay.createReplayClock({ startGw: 1, endGw: 38 });
  const progress = 0.5;
  const frameFor = (gw: number) => {
    const clock = { ...base, gw, positionInGwMs: base.gwDurationMs * progress };
    const { liveGw, fixtures } = replay.buildReplayLiveRankData({ bundle, clock });
    if (!liveGw || !fixtures) throw new Error('replay frame not ready');
    return { liveGw, fixtures };
  };
  const bonusFor = (gw: number, withoutLists: boolean) => {
    const { liveGw, fixtures } = frameFor(gw);
    const used = withoutLists
      ? fixtures.map((fixture) => {
          const bare = { ...fixture };
          delete bare.stats;
          return bare;
        })
      : fixtures;
    return [...predictBonusPoints(liveGw, used, bundle.bootstrap)].sort(([a], [b]) => a - b);
  };

  // One match each: a match's bps is the gameweek's, so the projection is unchanged.
  expect(bonusFor(1, false)).toEqual(bonusFor(1, true));

  // Gameweek 33 has clubs playing twice. Each match keeps its own bps, scaled to the clock.
  const gw = 33;
  const final = bundle.byGw.get(gw)?.fixtures ?? [];
  const bpsOf = (fixtures: typeof final) =>
    fixtures.map((fixture) =>
      (fixture.stats ?? [])
        .filter((stat) => stat.identifier === 'bps')
        .flatMap((stat) => [...stat.h, ...stat.a].map((entry) => entry.value))
    );
  expect(bpsOf(final).flat().length).toBeGreaterThan(0);
  expect(bpsOf(frameFor(gw).fixtures)).toEqual(
    bpsOf(final).map((values) => values.map((value) => Math.round(value * progress)))
  );
  expect(bonusFor(gw, false)).not.toEqual(bonusFor(gw, true));
});

describeFeature(feature, (f) => {
  f.Scenario(
    'Each gameweek finishes on the rank the bundle settled',
    ({ Given, When, Then, And }) => {
      let bundle: replay.ReplayBundle;
      let frames: ReplayFrame[] = [];

      Given('the committed replay bundle', () => {
        bundle = loadBundle();
      });
      When('each gameweek is replayed to full time', () => {
        frames = bundle.manifest.gameweeks.map((gw) => frameAt(bundle, gw, 1));
      });
      Then("the post-subs points match the gameweek's settled points", () => {
        const mismatches = frames
          .filter((frame) => frame.postSubsPoints !== settledRow(bundle, frame.gw).points)
          .map((frame) => `GW${frame.gw}: ${frame.postSubsPoints}`);
        expect(mismatches).toEqual([]);
      });
      And("the post-subs rank matches the gameweek's settled overall rank", () => {
        const mismatches = frames
          .filter((frame) => frame.postSubsRank !== settledRow(bundle, frame.gw).overall_rank)
          .map(
            (frame) =>
              `GW${frame.gw}: ${frame.postSubsRank} vs ${settledRow(bundle, frame.gw).overall_rank}`
          );
        expect(mismatches).toEqual([]);
      });
    }
  );

  f.Scenario('Each gameweek starts on the rank the last one settled', ({ Given, When, Then }) => {
    let bundle: replay.ReplayBundle;
    let frames: ReplayFrame[] = [];

    Given('the committed replay bundle', () => {
      bundle = loadBundle();
    });
    When('each gameweek from 2 is replayed at kickoff', () => {
      frames = bundle.manifest.gameweeks
        .filter((gw) => gw >= 2)
        .map((gw) => frameAt(bundle, gw, 0));
    });
    Then('the headline rank and the post-subs rank both equal the previous settled rank', () => {
      const mismatches = frames
        .filter((frame) => {
          const previous = settledRow(bundle, frame.gw - 1).overall_rank;
          return (
            frame.preGwRank !== previous ||
            frame.headlineRank !== previous ||
            frame.postSubsRank !== previous
          );
        })
        .map((frame) => `GW${frame.gw}: ${frame.headlineRank} / ${frame.postSubsRank}`);
      expect(mismatches).toEqual([]);
    });
  });

  f.Scenario(
    'The headline and post-subs ranks agree all through a gameweek',
    ({ Given, When, Then, And }) => {
      let bundle: replay.ReplayBundle;
      let frames: ReplayFrame[] = [];

      Given('the committed replay bundle', () => {
        bundle = loadBundle();
      });
      When('each gameweek is replayed at a quarter, half, three quarters and full time', () => {
        frames = bundle.manifest.gameweeks.flatMap((gw) =>
          [0.25, 0.5, 0.75, 1].map((progress) => frameAt(bundle, gw, progress))
        );
      });
      Then('the two ranks are equal whenever no substitution changes the points', () => {
        const mismatches = frames
          .filter((frame) => frame.livePoints === frame.postSubsPoints)
          .filter((frame) => frame.headlineRank !== frame.postSubsRank)
          .map((frame) => `GW${frame.gw}@${frame.progress}`);
        expect(mismatches).toEqual([]);
      });
      And('the post-subs rank is never worse when the substitutes add points', () => {
        const worse = frames
          .filter((frame) => frame.postSubsPoints > frame.livePoints)
          .filter((frame) => (frame.postSubsRank ?? 0) > (frame.headlineRank ?? 0))
          .map((frame) => `GW${frame.gw}@${frame.progress}`);
        expect(worse).toEqual([]);
      });
    }
  );

  f.Scenario(
    "What if? prices a change with the replay's own estimator",
    ({ Given, When, Then, And }) => {
      let bundle: replay.ReplayBundle;
      let frames: ReplayFrame[] = [];

      Given('the committed replay bundle', () => {
        bundle = loadBundle();
      });
      When('each gameweek is replayed at half time', () => {
        frames = bundle.manifest.gameweeks.map((gw) => frameAt(bundle, gw, 0.5));
      });
      Then('pricing the post-subs points gives the post-subs rank', () => {
        const mismatches = frames
          .filter((frame) => frame.pricedPostSubs?.liveRank !== frame.postSubsRank)
          .map(
            (frame) => `GW${frame.gw}: ${frame.pricedPostSubs?.liveRank} / ${frame.postSubsRank}`
          );
        expect(mismatches).toEqual([]);
      });
      And('the price comes from the rank curve, not the flat model', () => {
        const flat = frames
          .filter((frame) => frame.pricedPostSubs?.source !== 'official-curve')
          .map((frame) => `GW${frame.gw}: ${frame.pricedPostSubs?.source}`);
        expect(flat).toEqual([]);
      });
    }
  );
});
