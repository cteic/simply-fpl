import { computeDefConProgress, getClubColor, getKitUrl } from '@simplyfpl/fpl-client';
import type { BonusPrediction } from '@simplyfpl/fpl-client';
import type {
  FplBootstrapStatic,
  FplEntryGameweekPicks,
  FplLiveElement,
  FplLiveGameweek,
  FplPlayer,
} from '@simplyfpl/types';
import type { BadgeTone, ShirtKind } from '@simplyfpl/ui';

import type { LivePitchPlayer } from './live-pitch';

type SquadPick = FplEntryGameweekPicks['picks'][number];

const POSITION: Record<number, ShirtKind> = {
  1: 'gk',
  2: 'def',
  3: 'mid',
  4: 'fwd',
};

interface SquadLookups {
  elementsById: Map<number, FplPlayer>;
  teamShortById: Map<number, string>;
  teamCodeById: Map<number, number>;
  liveById: Map<number, FplLiveElement>;
}

interface PickContext {
  player: FplPlayer | undefined;
  live: FplLiveElement | undefined;
  teamShort: string;
  teamCode: number | undefined;
}

export interface SquadInput {
  picks: FplEntryGameweekPicks;
  bootstrap: FplBootstrapStatic;
  liveGw: FplLiveGameweek;
}

function buildLookups(bootstrap: FplBootstrapStatic, liveGw: FplLiveGameweek): SquadLookups {
  const elementsById = new Map<number, FplPlayer>();
  for (const e of bootstrap.elements) {
    elementsById.set(e.id, e);
  }
  const teamShortById = new Map<number, string>();
  const teamCodeById = new Map<number, number>();
  for (const t of bootstrap.teams) {
    teamShortById.set(t.id, t.short_name);
    teamCodeById.set(t.id, t.code);
  }
  const liveById = new Map(liveGw.elements.map((e) => [e.id, e]));
  return { elementsById, teamShortById, teamCodeById, liveById };
}

function contextFor(pick: SquadPick, lookups: SquadLookups): PickContext {
  const player = lookups.elementsById.get(pick.element);
  return {
    player,
    live: lookups.liveById.get(pick.element),
    teamShort: player ? (lookups.teamShortById.get(player.team) ?? '') : '',
    teamCode: player ? lookups.teamCodeById.get(player.team) : undefined,
  };
}

function kitUrlsFor(teamCode: number | undefined, isGoalkeeper: boolean) {
  return {
    kitUrl: teamCode !== undefined ? getKitUrl(teamCode, { isGoalkeeper }) : undefined,
    kitUrl2x: teamCode !== undefined ? getKitUrl(teamCode, { isGoalkeeper, size: 220 }) : undefined,
  };
}

function ownershipFor(player: FplPlayer | undefined): number | undefined {
  const ownershipPercent = player ? Number.parseFloat(player.selected_by_percent) : undefined;
  return ownershipPercent !== undefined && Number.isFinite(ownershipPercent)
    ? ownershipPercent
    : undefined;
}

function sharedFields(pick: SquadPick, ctx: PickContext) {
  const isGoalkeeper = ctx.player?.element_type === 1;
  return {
    key: pick.element,
    position: POSITION[ctx.player?.element_type ?? 3] ?? 'mid',
    ...kitUrlsFor(ctx.teamCode, isGoalkeeper),
    accentColor: getClubColor(ctx.teamShort),
    ownershipPercent: ownershipFor(ctx.player),
  };
}

function starterTone(isTbp: boolean, isCaptain: boolean, points: number): BadgeTone {
  let tone: BadgeTone = 'default';
  if (isTbp) tone = 'tbp';
  else if (isCaptain) tone = 'captain';
  else if (points >= 10) tone = 'hot';
  return tone;
}

function starterDefcon(ctx: PickContext): LivePitchPlayer['defcon'] {
  const { player, live } = ctx;
  const defconProgress =
    player && live
      ? computeDefConProgress(player.element_type, {
          clearances_blocks_interceptions: live.stats.clearances_blocks_interceptions,
          tackles: live.stats.tackles,
        })
      : null;
  return defconProgress?.eligible
    ? {
        current: defconProgress.current,
        threshold: defconProgress.threshold,
        percentage: defconProgress.percentage,
        awarded: defconProgress.awarded,
        breakdown: `CBI: ${defconProgress.cbi}, T: ${defconProgress.tackles} = ${defconProgress.current}/${defconProgress.threshold}${defconProgress.awarded ? ' ✓' : ''}`,
      }
    : undefined;
}

function provisionalBonusLabelFor(bonusInfo: BonusPrediction | undefined): string {
  return bonusInfo && bonusInfo.provisional && bonusInfo.bonus > 0
    ? ` · +${bonusInfo.bonus}b?`
    : '';
}

function starterPoints(pick: SquadPick, ctx: PickContext, bonusInfo: BonusPrediction | undefined) {
  const basePoints = ctx.live?.stats.total_points ?? 0;
  const additionalBonus = bonusInfo?.provisional ? bonusInfo.bonus : 0;
  return (basePoints + additionalBonus) * pick.multiplier;
}

function buildStarter(
  pick: SquadPick,
  lookups: SquadLookups,
  bonusMap: Map<number, BonusPrediction>
): LivePitchPlayer {
  const ctx = contextFor(pick, lookups);
  const bonusInfo = bonusMap.get(pick.element);
  const points = starterPoints(pick, ctx, bonusInfo);
  const isCaptain = pick.is_captain;
  const isTbp = (ctx.live?.stats.minutes ?? 0) === 0;
  const name = `${ctx.player?.web_name ?? '?'}${isCaptain ? ' (C)' : ''}`;
  const detail = isTbp
    ? `${ctx.teamShort} · TBP`
    : `${ctx.teamShort}${provisionalBonusLabelFor(bonusInfo)}`;
  return {
    ...sharedFields(pick, ctx),
    name,
    detail,
    badge: isTbp ? '–' : String(points),
    badgeTone: starterTone(isTbp, isCaptain, points),
    defcon: starterDefcon(ctx),
    isCaptain: pick.is_captain,
  };
}

export function rowsForFormation(
  { picks, bootstrap, liveGw }: SquadInput,
  bonusMap: Map<number, BonusPrediction>,
  originalPicks?: FplEntryGameweekPicks
): LivePitchPlayer[][] {
  const lookups = buildLookups(bootstrap, liveGw);

  const starters = picks.picks.filter((p) => p.position <= 11);
  const grouped: Record<ShirtKind, typeof starters> = {
    gk: [],
    def: [],
    mid: [],
    fwd: [],
    bch: [],
  };
  for (const pick of starters) {
    const player = lookups.elementsById.get(pick.element);
    if (!player) continue;
    const kind = POSITION[player.element_type] ?? 'mid';
    grouped[kind].push(pick);
  }

  function build(picksOfRow: typeof starters) {
    return picksOfRow.map((pick) => {
      const player = buildStarter(pick, lookups, bonusMap);
      if (!originalPicks) return player;
      const isSub = originalPicks.picks.some((p) => p.element === pick.element && p.position > 11);
      return { ...player, isSub };
    });
  }

  const rows = [build(grouped.gk), build(grouped.def), build(grouped.mid), build(grouped.fwd)];
  return rows;
}

function buildBenchPlayer(pick: SquadPick, lookups: SquadLookups): LivePitchPlayer {
  const ctx = contextFor(pick, lookups);
  const points = ctx.live?.stats.total_points ?? 0;
  return {
    ...sharedFields(pick, ctx),
    name: ctx.player?.web_name ?? '?',
    detail: ctx.teamShort,
    badge: String(points),
    badgeTone: 'bench',
    defcon: undefined,
    isCaptain: false,
  };
}

export function benchPlayers({ picks, bootstrap, liveGw }: SquadInput): LivePitchPlayer[] {
  const lookups = buildLookups(bootstrap, liveGw);
  return picks.picks.filter((p) => p.position > 11).map((pick) => buildBenchPlayer(pick, lookups));
}

export function deriveFormation(
  picks: FplEntryGameweekPicks,
  bootstrap: FplBootstrapStatic
): string {
  const elementsById = new Map<number, FplPlayer>();
  for (const e of bootstrap.elements) elementsById.set(e.id, e);
  let def = 0;
  let mid = 0;
  let fwd = 0;
  for (const pick of picks.picks.filter((p) => p.position <= 11)) {
    const player = elementsById.get(pick.element);
    if (!player) continue;
    if (player.element_type === 2) def += 1;
    if (player.element_type === 3) mid += 1;
    if (player.element_type === 4) fwd += 1;
  }
  return `${def}–${mid}–${fwd}`;
}

export function provisionalBonusTotalFor(
  picks: FplEntryGameweekPicks,
  bonusMap: Map<number, BonusPrediction>
): number {
  return picks.picks
    .filter((p) => p.position <= 11)
    .reduce((sum, p) => {
      const info = bonusMap.get(p.element);
      const bonus = info?.provisional ? info.bonus : 0;
      return sum + bonus * p.multiplier;
    }, 0);
}

export function defconGwPointsFor({ picks, bootstrap, liveGw }: SquadInput): number {
  return picks.picks
    .filter((p) => p.position <= 11)
    .reduce((sum, p) => {
      const player = bootstrap.elements.find((e) => e.id === p.element);
      const live = liveGw.elements.find((e) => e.id === p.element);
      if (!player || !live) return sum;
      const progress = computeDefConProgress(player.element_type, {
        clearances_blocks_interceptions: live.stats.clearances_blocks_interceptions,
        tackles: live.stats.tackles,
      });
      return sum + (progress.awarded ? 2 : 0);
    }, 0);
}

export function playersPlayedFor({ picks, liveGw }: SquadInput): number {
  const liveById = new Map(liveGw.elements.map((e) => [e.id, e]));
  return picks.picks.filter(
    (p) => p.position <= 11 && (liveById.get(p.element)?.stats.minutes ?? 0) > 0
  ).length;
}

export function pitchFor(
  ready: SquadInput | null,
  bonusMap: Map<number, BonusPrediction>,
  originalPicks?: FplEntryGameweekPicks
) {
  if (!ready) {
    return {
      formation: '4–4–2',
      pitchRows: [],
      bench: [],
      provisionalBonusTotal: 0,
      defconGwPoints: 0,
      playersPlayed: null,
    };
  }
  return {
    formation: deriveFormation(ready.picks, ready.bootstrap),
    pitchRows: rowsForFormation(ready, bonusMap, originalPicks),
    bench: benchPlayers(ready),
    provisionalBonusTotal: provisionalBonusTotalFor(ready.picks, bonusMap),
    defconGwPoints: defconGwPointsFor(ready),
    playersPlayed: playersPlayedFor(ready),
  };
}
