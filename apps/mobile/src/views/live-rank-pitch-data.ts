import { getClubColor, getKitUrl } from '@simplyfpl/fpl-client';
import type { BonusPrediction } from '@simplyfpl/fpl-client';
import type {
  FplBootstrapStatic,
  FplEntryGameweekPicks,
  FplLiveElement,
  FplLiveGameweek,
  FplPlayer,
} from '@simplyfpl/types';
import type { BadgeTone, ShirtKind } from '@simplyfpl/ui';

const POSITION: Record<number, ShirtKind> = { 1: 'gk', 2: 'def', 3: 'mid', 4: 'fwd' };

export interface PitchPlayer {
  key: number;
  isCaptain?: boolean;
  isSub?: boolean;
  name: string;
  detail: string;
  position: ShirtKind;
  badge: string;
  badgeTone: BadgeTone;
  kitUrl: string | undefined;
  kitUrl2x: string | undefined;
  accentColor: string | undefined;
  ownershipPercent: number | undefined;
}

export interface PitchInputs {
  picks: FplEntryGameweekPicks;
  bootstrap: FplBootstrapStatic;
  liveGw: FplLiveGameweek;
}

type Pick = FplEntryGameweekPicks['picks'][number];

function buildMaps(bootstrap: FplBootstrapStatic) {
  const elementsById = new Map<number, FplPlayer>();
  for (const e of bootstrap.elements) elementsById.set(e.id, e);
  const teamShortById = new Map<number, string>();
  const teamCodeById = new Map<number, number>();
  for (const t of bootstrap.teams) {
    teamShortById.set(t.id, t.short_name);
    teamCodeById.set(t.id, t.code);
  }
  return { elementsById, teamShortById, teamCodeById };
}

type PlayerMaps = ReturnType<typeof buildMaps>;

function kitUrls(teamCode: number | undefined, isGoalkeeper: boolean) {
  if (teamCode === undefined) return { kitUrl: undefined, kitUrl2x: undefined };
  return {
    kitUrl: getKitUrl(teamCode, { isGoalkeeper }),
    kitUrl2x: getKitUrl(teamCode, { isGoalkeeper, size: 220 }),
  };
}

function ownershipPercent(player: FplPlayer | undefined): number | undefined {
  const ownership = player ? Number.parseFloat(player.selected_by_percent) : undefined;
  return ownership !== undefined && Number.isFinite(ownership) ? ownership : undefined;
}

function sharedPlayerFields(player: FplPlayer | undefined, maps: PlayerMaps) {
  const teamShort = player ? (maps.teamShortById.get(player.team) ?? '') : '';
  const teamCode = player ? maps.teamCodeById.get(player.team) : undefined;
  const isGoalkeeper = player?.element_type === 1;
  return {
    teamShort,
    position: POSITION[player?.element_type ?? 3] ?? 'mid',
    ...kitUrls(teamCode, isGoalkeeper),
    accentColor: getClubColor(teamShort),
    ownershipPercent: ownershipPercent(player),
  };
}

function starterTone(isTbp: boolean, isCaptain: boolean, points: number): BadgeTone {
  let tone: BadgeTone = 'default';
  if (isTbp) tone = 'tbp';
  else if (isCaptain) tone = 'captain';
  else if (points >= 10) tone = 'hot';
  return tone;
}

function provisionalBonusLabel(bonusInfo: BonusPrediction | undefined): string {
  return bonusInfo && bonusInfo.provisional && bonusInfo.bonus > 0
    ? ` · +${bonusInfo.bonus}b?`
    : '';
}

interface StarterContext {
  maps: PlayerMaps;
  liveById: Map<number, FplLiveElement>;
  bonusMap: Map<number, BonusPrediction>;
}

function starterPoints(
  pick: Pick,
  live: FplLiveElement | undefined,
  bonusInfo: BonusPrediction | undefined
): number {
  const basePoints = live?.stats.total_points ?? 0;
  const additionalBonus = bonusInfo?.provisional ? bonusInfo.bonus : 0;
  return (basePoints + additionalBonus) * pick.multiplier;
}

function toStarter(pick: Pick, context: StarterContext): PitchPlayer {
  const player = context.maps.elementsById.get(pick.element);
  const live = context.liveById.get(pick.element);
  const { teamShort, ...shared } = sharedPlayerFields(player, context.maps);
  const bonusInfo = context.bonusMap.get(pick.element);
  const points = starterPoints(pick, live, bonusInfo);
  const isCaptain = pick.is_captain;
  const isTbp = (live?.stats.minutes ?? 0) === 0;
  return {
    key: pick.element,
    isCaptain,
    name: `${player?.web_name ?? '?'}${isCaptain ? ' (C)' : ''}`,
    detail: isTbp ? `${teamShort} · TBP` : `${teamShort}${provisionalBonusLabel(bonusInfo)}`,
    badge: isTbp ? '–' : String(points),
    badgeTone: starterTone(isTbp, isCaptain, points),
    ...shared,
  };
}

export function rowsForFormation(
  inputs: PitchInputs,
  bonusMap: Map<number, BonusPrediction>,
  originalPicks?: FplEntryGameweekPicks
): PitchPlayer[][] {
  const { picks, bootstrap, liveGw } = inputs;
  const maps = buildMaps(bootstrap);
  const liveById = new Map(liveGw.elements.map((e) => [e.id, e]));
  const starters = picks.picks.filter((p) => p.position <= 11);
  const grouped: Record<ShirtKind, typeof starters> = {
    gk: [],
    def: [],
    mid: [],
    fwd: [],
    bch: [],
  };
  for (const pick of starters) {
    const player = maps.elementsById.get(pick.element);
    if (!player) continue;
    grouped[POSITION[player.element_type] ?? 'mid'].push(pick);
  }

  const context: StarterContext = { maps, liveById, bonusMap };
  function build(picksOfRow: typeof starters): PitchPlayer[] {
    return picksOfRow.map((pick) => {
      if (!originalPicks) return toStarter(pick, context);
      // A projected vice-captain may have inherited the multiplier without
      // changing the original FPL captain flag.
      const wasBenched = originalPicks.picks.some(
        (p) => p.element === pick.element && p.position > 11
      );
      return {
        ...toStarter({ ...pick, is_captain: pick.multiplier > 1 }, context),
        isSub: wasBenched,
      };
    });
  }

  return [build(grouped.gk), build(grouped.def), build(grouped.mid), build(grouped.fwd)];
}

export function benchPlayers(inputs: PitchInputs): PitchPlayer[] {
  const { picks, bootstrap, liveGw } = inputs;
  const maps = buildMaps(bootstrap);
  const liveById = new Map(liveGw.elements.map((e) => [e.id, e]));
  return picks.picks
    .filter((p) => p.position > 11)
    .sort((a, b) => a.position - b.position)
    .map((pick) => {
      const player = maps.elementsById.get(pick.element);
      const live = liveById.get(pick.element);
      const { teamShort, ...shared } = sharedPlayerFields(player, maps);
      return {
        key: pick.element,
        name: player?.web_name ?? '?',
        detail: teamShort,
        badge: String(live?.stats.total_points ?? 0),
        badgeTone: 'bench' as const,
        ...shared,
      };
    });
}

export function deriveFormation(
  picks: FplEntryGameweekPicks,
  bootstrap: FplBootstrapStatic
): string {
  const { elementsById } = buildMaps(bootstrap);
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
