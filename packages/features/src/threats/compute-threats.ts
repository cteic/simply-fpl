import type {
  FplBootstrapStatic,
  FplEntryGameweekPicks,
  FplFixture,
  FplLiveGameweek,
  FplPlayer,
} from '@simplyfpl/types';

import type { CohortSnapshotPayload } from '../cohorts/types';
import { derivePlayingStatus, type ThreatPlayingStatus } from './playing-status';

export type ThreatPosition = 'gk' | 'def' | 'mid' | 'fwd';

const POSITION_FROM_ELEMENT_TYPE: Record<number, ThreatPosition> = {
  1: 'gk',
  2: 'def',
  3: 'mid',
  4: 'fwd',
};

export interface Threat {
  elementId: number;
  name: string;
  teamShort: string;
  teamCode: number;
  position: ThreatPosition;
  ownedByCount: number;
  ownedByPct: number;
  captainPct: number;
  effectiveOwnershipPct: number;
  livePoints: number;
  minutes: number;
  liveRankImpactIfTheyHaul: number;
  pointsLostToThreat: number;
  scorePct: number | null;
  playingStatus: ThreatPlayingStatus;
}

export type ThreatStatusFilter = 'all' | ThreatPlayingStatus;

interface ComputeArgs {
  yourPicks: FplEntryGameweekPicks;
  cohort: CohortSnapshotPayload;
  bootstrap: FplBootstrapStatic;
  liveGw: FplLiveGameweek;
  fixtures: FplFixture[];
  haulPoints?: number;
  nowMs?: number;
}

const DEFAULT_HAUL_POINTS = 8;

export function filterThreatsByStatus(threats: Threat[], filter: ThreatStatusFilter): Threat[] {
  if (filter === 'all') return threats;
  return threats.filter((threat) => threat.playingStatus === filter);
}

type LiveElement = FplLiveGameweek['elements'][number];

interface ThreatContext {
  playersById: Map<number, FplPlayer>;
  teamById: Map<number, { shortName: string; code: number }>;
  liveById: Map<number, LiveElement>;
  captainCounts: Map<number, number>;
  cohortSize: number;
  avgEventPoints: number;
  fixtures: FplFixture[];
  haulPoints: number;
  nowMs: number;
}

function countByPlayer<T>(
  rows: T[],
  pick: (row: T) => [playerId: number, count: number]
): Map<number, number> {
  const counts = new Map<number, number>();
  for (const row of rows) {
    const [playerId, count] = pick(row);
    counts.set(playerId, count);
  }
  return counts;
}

function teamDetails(player: FplPlayer, ctx: ThreatContext) {
  const team = ctx.teamById.get(player.team);
  return {
    teamShort: team?.shortName ?? '',
    teamCode: team?.code ?? 0,
    position: POSITION_FROM_ELEMENT_TYPE[player.element_type] ?? 'mid',
  };
}

function liveStats(elementId: number, ctx: ThreatContext) {
  const live = ctx.liveById.get(elementId);
  return {
    livePoints: live?.stats.total_points ?? 0,
    minutes: live?.stats.minutes ?? 0,
  };
}

function buildThreat(player: FplPlayer, ownedByCount: number, ctx: ThreatContext): Threat {
  const elementId = player.id;
  const { teamShort, teamCode, position } = teamDetails(player, ctx);
  const ownedByPct = (ownedByCount / ctx.cohortSize) * 100;
  const captainCount = ctx.captainCounts.get(elementId) ?? 0;
  const captainPct = (captainCount / ctx.cohortSize) * 100;
  const effectiveOwnershipPct = ownedByPct + captainPct;
  const { livePoints, minutes } = liveStats(elementId, ctx);
  const liveRankImpactIfTheyHaul = (effectiveOwnershipPct / 100) * ctx.haulPoints;
  const pointsLostToThreat = (effectiveOwnershipPct / 100) * livePoints;
  const scorePct = ctx.avgEventPoints > 0 ? (pointsLostToThreat / ctx.avgEventPoints) * 100 : null;
  const playingStatus = derivePlayingStatus({
    teamId: player.team,
    fixtures: ctx.fixtures,
    minutes,
    nowMs: ctx.nowMs,
  });

  return {
    elementId,
    name: player.web_name,
    teamShort,
    teamCode,
    position,
    ownedByCount,
    ownedByPct,
    captainPct,
    effectiveOwnershipPct,
    livePoints,
    minutes,
    liveRankImpactIfTheyHaul,
    pointsLostToThreat,
    scorePct,
    playingStatus,
  };
}

export function computeThreats({
  yourPicks,
  cohort,
  bootstrap,
  liveGw,
  fixtures,
  haulPoints = DEFAULT_HAUL_POINTS,
  nowMs = Date.now(),
}: ComputeArgs): Threat[] {
  const yourElementIds = new Set(yourPicks.picks.map((p) => p.element));

  const playersById = new Map<number, FplPlayer>();
  for (const player of bootstrap.elements) playersById.set(player.id, player);

  const teamById = new Map<number, { shortName: string; code: number }>();
  for (const team of bootstrap.teams) {
    teamById.set(team.id, { shortName: team.short_name, code: team.code });
  }

  const liveById = new Map(liveGw.elements.map((e) => [e.id, e]));

  const cohortSize = cohort.entries_sampled;
  if (cohortSize <= 0) return [];

  const startingCounts = countByPlayer(cohort.ownership, (own) => [
    own.player_id,
    own.starting_count,
  ]);
  const captainCounts = countByPlayer(cohort.captains, (cap) => [cap.player_id, cap.count]);

  const ctx: ThreatContext = {
    playersById,
    teamById,
    liveById,
    captainCounts,
    cohortSize,
    avgEventPoints: cohort.avg_event_points,
    fixtures,
    haulPoints,
    nowMs,
  };

  const threats: Threat[] = [];

  for (const [elementId, ownedByCount] of startingCounts) {
    if (yourElementIds.has(elementId)) continue;
    const player = playersById.get(elementId);
    if (!player) continue;
    threats.push(buildThreat(player, ownedByCount, ctx));
  }

  threats.sort((a, b) => b.liveRankImpactIfTheyHaul - a.liveRankImpactIfTheyHaul);
  return threats;
}
