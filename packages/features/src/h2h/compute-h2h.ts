import type {
  FplBootstrapStatic,
  FplEntry,
  FplEntryGameweekPicks,
  FplLiveGameweek,
  FplPlayer,
} from '@simplyfpl/types';

export type H2hPosition = 'gk' | 'def' | 'mid' | 'fwd';

const POSITION_FROM_ELEMENT_TYPE: Record<number, H2hPosition> = {
  1: 'gk',
  2: 'def',
  3: 'mid',
  4: 'fwd',
};

export interface H2hPlayer {
  id: number;
  name: string;
  teamShort: string;
  teamCode: number;
  position: H2hPosition;
  rawPoints: number;
  effectivePoints: number;
  isCaptain: boolean;
  isViceCaptain: boolean;
  minutes: number;
}

export interface H2hSide {
  entryId: number;
  managerName: string;
  teamName: string;
  gwPoints: number;
  transferCost: number;
  netGwPoints: number;
  overallRank: number | null;
  captain: H2hPlayer | null;
  xi: H2hPlayer[];
  bench: H2hPlayer[];
  formation: string;
}

export interface H2hResult {
  you: H2hSide;
  them: H2hSide;
  scoreDelta: number; // you.netGwPoints - them.netGwPoints
  differentialYou: H2hPlayer[];
  differentialThem: H2hPlayer[];
  commonPicks: H2hPlayer[];
}

interface ComputeArgs {
  yourEntry: FplEntry;
  theirEntry: FplEntry;
  yourPicks: FplEntryGameweekPicks;
  theirPicks: FplEntryGameweekPicks;
  bootstrap: FplBootstrapStatic;
  liveGw: FplLiveGameweek;
}

type Pick = FplEntryGameweekPicks['picks'][number];
type LiveElement = FplLiveGameweek['elements'][number];

interface SideLookups {
  playersById: Map<number, FplPlayer>;
  teamShortById: Map<number, string>;
  teamCodeById: Map<number, number>;
  liveById: Map<number, LiveElement>;
}

function buildLookups(bootstrap: FplBootstrapStatic, liveGw: FplLiveGameweek): SideLookups {
  const playersById = new Map<number, FplPlayer>();
  for (const player of bootstrap.elements) playersById.set(player.id, player);

  const teamShortById = new Map<number, string>();
  const teamCodeById = new Map<number, number>();
  for (const team of bootstrap.teams) {
    teamShortById.set(team.id, team.short_name);
    teamCodeById.set(team.id, team.code);
  }

  const liveById = new Map(liveGw.elements.map((e) => [e.id, e]));
  return { playersById, teamShortById, teamCodeById, liveById };
}

function buildPlayer(player: FplPlayer, pick: Pick, lookups: SideLookups): H2hPlayer {
  const live = lookups.liveById.get(pick.element);
  const raw = live?.stats.total_points ?? 0;
  const effective = raw * pick.multiplier;
  return {
    id: player.id,
    name: player.web_name,
    teamShort: lookups.teamShortById.get(player.team) ?? '',
    teamCode: lookups.teamCodeById.get(player.team) ?? 0,
    position: POSITION_FROM_ELEMENT_TYPE[player.element_type] ?? 'mid',
    rawPoints: raw,
    effectivePoints: effective,
    isCaptain: pick.is_captain,
    isViceCaptain: pick.is_vice_captain,
    minutes: live?.stats.minutes ?? 0,
  };
}

function formationOf(xi: H2hPlayer[]): string {
  let def = 0;
  let mid = 0;
  let fwd = 0;
  for (const p of xi) {
    if (p.position === 'def') def += 1;
    else if (p.position === 'mid') mid += 1;
    else if (p.position === 'fwd') fwd += 1;
  }
  return `${def}–${mid}–${fwd}`;
}

function splitSquad(picks: FplEntryGameweekPicks, lookups: SideLookups) {
  const xi: H2hPlayer[] = [];
  const bench: H2hPlayer[] = [];
  let captain: H2hPlayer | null = null;

  const orderedPicks = [...picks.picks].sort((a, b) => a.position - b.position);

  for (const pick of orderedPicks) {
    const player = lookups.playersById.get(pick.element);
    if (!player) continue;
    const built = buildPlayer(player, pick, lookups);
    if (pick.position <= 11) {
      xi.push(built);
      if (pick.is_captain) captain = built;
    } else {
      bench.push(built);
    }
  }

  return { xi, bench, captain };
}

function buildSide(entry: FplEntry, picks: FplEntryGameweekPicks, lookups: SideLookups): H2hSide {
  const { xi, bench, captain } = splitSquad(picks, lookups);

  const gwPoints = xi.reduce((sum, p) => sum + p.effectivePoints, 0);
  const transferCost = picks.entry_history.event_transfers_cost;

  return {
    entryId: entry.id,
    managerName: `${entry.player_first_name} ${entry.player_last_name}`.trim(),
    teamName: entry.name,
    gwPoints,
    transferCost,
    netGwPoints: gwPoints - transferCost,
    overallRank: entry.summary_overall_rank ?? null,
    captain,
    xi,
    bench,
    formation: formationOf(xi),
  };
}

function byEffectivePointsDesc(a: H2hPlayer, b: H2hPlayer): number {
  return b.effectivePoints - a.effectivePoints;
}

export function computeH2h({
  yourEntry,
  theirEntry,
  yourPicks,
  theirPicks,
  bootstrap,
  liveGw,
}: ComputeArgs): H2hResult {
  const lookups = buildLookups(bootstrap, liveGw);

  const you = buildSide(yourEntry, yourPicks, lookups);
  const them = buildSide(theirEntry, theirPicks, lookups);

  const yourIds = new Set(you.xi.map((p) => p.id));
  const theirIds = new Set(them.xi.map((p) => p.id));

  const differentialYou = you.xi.filter((p) => !theirIds.has(p.id)).sort(byEffectivePointsDesc);
  const differentialThem = them.xi.filter((p) => !yourIds.has(p.id)).sort(byEffectivePointsDesc);
  const commonPicks = you.xi.filter((p) => theirIds.has(p.id)).sort(byEffectivePointsDesc);

  return {
    you,
    them,
    scoreDelta: you.netGwPoints - them.netGwPoints,
    differentialYou,
    differentialThem,
    commonPicks,
  };
}
