import { describe, expect, it } from 'vitest';

import { hasDistribution } from './estimate-rank';
import {
  APPROX_TOTAL_FPL_ENTRIES,
  computeRankDetails,
  estimateLiveRank,
  estimateLiveRankSmart,
} from './live-rank';
import type { RankEstimateSource } from './live-rank';

describe('estimateLiveRankSmart', () => {
  it('uses the captured distribution when one exists for the gw', () => {
    const flat = estimateLiveRank(5_000_000, 75, 50);
    const smart = estimateLiveRankSmart(
      { gw: 1, preGwRank: 5_000_000, livePoints: 75, avgEntryScore: 50 },
      { useDistributionModel: true }
    );
    expect(smart.liveRank).not.toBe(flat.liveRank);
    expect(smart.liveRank).toBeGreaterThanOrEqual(1);
    expect(smart.liveRank).toBeLessThanOrEqual(APPROX_TOTAL_FPL_ENTRIES);
  });

  it('scales the estimate by the gameweek ranked_count when bootstrap carries one', () => {
    const events = (rankedCount?: number) => [
      {
        id: 1,
        name: 'Gameweek 1',
        deadline_time: '2025-08-15T17:30:00Z',
        is_current: true,
        is_next: false,
        is_previous: false,
        average_entry_score: 50,
        highest_score: null,
        finished: false,
        ...(rankedCount === undefined ? {} : { ranked_count: rankedCount }),
      },
    ];
    const withCount = estimateLiveRankSmart(
      { gw: 1, preGwRank: 5_000_000, livePoints: 75, avgEntryScore: 50 },
      {
        bootstrap: { elements: [], teams: [], element_types: [], events: events(5_500_000) },
        useDistributionModel: true,
      }
    );
    const withoutCount = estimateLiveRankSmart(
      { gw: 1, preGwRank: 5_000_000, livePoints: 75, avgEntryScore: 50 },
      {
        bootstrap: { elements: [], teams: [], element_types: [], events: events() },
        useDistributionModel: true,
      }
    );
    expect(withCount.liveRank).toBeLessThan(withoutCount.liveRank);
    expect(withCount.liveRank).toBeLessThanOrEqual(5_500_000);
  });

  it('falls back to flat-700 when no distribution exists for the gw', () => {
    const flat = estimateLiveRank(100_000, 50, 30);
    const smart = estimateLiveRankSmart({
      gw: 999,
      preGwRank: 100_000,
      livePoints: 50,
      avgEntryScore: 30,
    });
    expect(smart).toEqual(flat);
  });

  it('a higher score yields a better (smaller) rank for the same pre-gw rank', () => {
    const lowScore = estimateLiveRankSmart(
      { gw: 1, preGwRank: 5_000_000, livePoints: 40, avgEntryScore: 50 },
      {
        useDistributionModel: true,
      }
    );
    const highScore = estimateLiveRankSmart(
      { gw: 1, preGwRank: 5_000_000, livePoints: 90, avgEntryScore: 50 },
      {
        useDistributionModel: true,
      }
    );
    expect(highScore.liveRank).toBeLessThan(lowScore.liveRank);
  });

  it('ignores a captured distribution unless the caller opts in', () => {
    const flat = estimateLiveRank(5_000_000, 75, 50);
    const defaulted = estimateLiveRankSmart({
      gw: 1,
      preGwRank: 5_000_000,
      livePoints: 75,
      avgEntryScore: 50,
    });
    expect(hasDistribution(1, 'overall')).toBe(true);
    expect(defaulted).toEqual(flat);
    expect(defaulted.source).toBe('flat-heuristic' satisfies RankEstimateSource);
  });

  it('respects a totalEntries override', () => {
    const small = estimateLiveRankSmart(
      { gw: 1, preGwRank: 50_000, livePoints: 70, avgEntryScore: 50 },
      {
        totalEntries: 100_000,
        useDistributionModel: true,
      }
    );
    const large = estimateLiveRankSmart(
      { gw: 1, preGwRank: 5_000_000, livePoints: 70, avgEntryScore: 50 },
      {
        totalEntries: 10_000_000,
        useDistributionModel: true,
      }
    );
    expect(small.liveRank).toBeLessThanOrEqual(100_000);
    expect(large.liveRank).toBeLessThanOrEqual(10_000_000);
    expect(large.liveRank).toBeGreaterThan(small.liveRank);
  });
});

describe('computeRankDetails with gw arg', () => {
  it('uses the smart estimator when gw points at a captured distribution', () => {
    const flat = computeRankDetails({
      preGwRank: 2_000_000,
      livePoints: 75,
      postSubsPoints: 80,
      avgEntryScore: 50,
    });
    const smart = computeRankDetails(
      { preGwRank: 2_000_000, livePoints: 75, postSubsPoints: 80, avgEntryScore: 50, gw: 1 },
      {
        useDistributionModel: true,
      }
    );
    expect(smart).not.toBeNull();
    expect(flat).not.toBeNull();
    if (smart && flat) {
      expect(smart.preSubsRank).not.toBe(flat.preSubsRank);
    }
  });

  it('omitting gw keeps the original flat-700 behavior', () => {
    const result = computeRankDetails({
      preGwRank: 100_000,
      livePoints: 50,
      postSubsPoints: 58,
      avgEntryScore: 30,
    });
    expect(result?.preSubsRank).toBe(86_000);
    expect(result?.postSubsRank).toBe(80_400);
  });
});
