import type {
  FplBootstrapStatic,
  FplEntryGameweekPicks,
  FplEntryPick,
  FplLiveElement,
  FplLiveGameweek,
} from '@simplyfpl/types';

const POSITION_GK = 1;
const POSITION_DEF = 2;
const POSITION_MID = 3;
const POSITION_FWD = 4;

interface FormationCounts {
  gk: number;
  def: number;
  mid: number;
  fwd: number;
}

function elementTypeOf(elementId: number, bootstrap: FplBootstrapStatic): number | null {
  const player = bootstrap.elements.find((e) => e.id === elementId);
  return player ? player.element_type : null;
}

function formationFromPicks(picks: FplEntryPick[], bootstrap: FplBootstrapStatic): FormationCounts {
  const counts: FormationCounts = { gk: 0, def: 0, mid: 0, fwd: 0 };
  for (const pick of picks.filter((p) => p.position <= 11)) {
    const type = elementTypeOf(pick.element, bootstrap);
    if (type === POSITION_GK) counts.gk += 1;
    else if (type === POSITION_DEF) counts.def += 1;
    else if (type === POSITION_MID) counts.mid += 1;
    else if (type === POSITION_FWD) counts.fwd += 1;
  }
  return counts;
}

function isValidFormation(counts: FormationCounts): boolean {
  if (counts.gk !== 1) return false;
  if (counts.def < 3 || counts.def > 5) return false;
  if (counts.mid < 2 || counts.mid > 5) return false;
  if (counts.fwd < 1 || counts.fwd > 3) return false;
  return counts.gk + counts.def + counts.mid + counts.fwd === 11;
}

interface AutosubContext {
  liveMap: Map<number, FplLiveElement>;
  bootstrap: FplBootstrapStatic;
  usedBench: Set<number>;
}

function hasPlayed(elementId: number, liveMap: Map<number, FplLiveElement>): boolean {
  const live = liveMap.get(elementId);
  return live !== undefined && live.stats.minutes > 0;
}

function isEligibleCandidate(
  candidate: FplEntryPick,
  starterType: number,
  ctx: AutosubContext
): boolean {
  if (!hasPlayed(candidate.element, ctx.liveMap)) return false;

  const candType = elementTypeOf(candidate.element, ctx.bootstrap);
  if (candType === null) return false;

  // GK can only be replaced by GK and vice versa.
  return (starterType === POSITION_GK) === (candType === POSITION_GK);
}

function findReplacement(
  workingPicks: FplEntryPick[],
  starter: FplEntryPick,
  ctx: AutosubContext
): FplEntryPick | null {
  const starterType = elementTypeOf(starter.element, ctx.bootstrap);
  if (starterType === null) return null;

  const benchCandidates = workingPicks
    .filter((p) => p.position > 11 && !ctx.usedBench.has(p.element))
    .sort((a, b) => a.position - b.position);

  for (const candidate of benchCandidates) {
    if (!isEligibleCandidate(candidate, starterType, ctx)) continue;

    const simulated = workingPicks.map((p) => {
      if (p.element === starter.element) return { ...p, position: candidate.position };
      if (p.element === candidate.element) return { ...p, position: starter.position };
      return p;
    });
    if (!isValidFormation(formationFromPicks(simulated, ctx.bootstrap))) continue;

    return candidate;
  }
  return null;
}

function applySwap(
  workingPicks: FplEntryPick[],
  starter: FplEntryPick,
  replacement: FplEntryPick
): FplEntryPick[] {
  const swappedStarterPos = replacement.position;
  const swappedStarterMult = 0;
  const swappedBenchPos = starter.position;
  // A substitute never inherits the armband: the vice-captain takes it.
  const swappedBenchMult = 1;
  return workingPicks.map((p) => {
    if (p.element === starter.element) {
      return { ...p, position: swappedStarterPos, multiplier: swappedStarterMult };
    }
    if (p.element === replacement.element) {
      return { ...p, position: swappedBenchPos, multiplier: swappedBenchMult };
    }
    return p;
  });
}

/**
 * FPL's armband rule: a captain who plays no minutes hands their multiplier to
 * the vice-captain, as long as the vice-captain played. If both blanked, nobody
 * gets it. Uses the same "0 minutes means did not play" reading as the subs.
 */
function promoteViceCaptain(
  picks: FplEntryPick[],
  liveMap: Map<number, FplLiveElement>
): FplEntryPick[] {
  const captain = picks.find((p) => p.is_captain);
  if (!captain || captain.multiplier <= 1 || hasPlayed(captain.element, liveMap)) return picks;

  const vice = picks.find((p) => p.is_vice_captain);
  const armbandTaker =
    vice && vice.position <= 11 && hasPlayed(vice.element, liveMap) ? vice.element : null;

  return picks.map((p) => {
    if (p.element === captain.element) return { ...p, multiplier: 1 };
    if (p.element === armbandTaker) return { ...p, multiplier: captain.multiplier };
    return p;
  });
}

/**
 * Apply standard FPL autosub rules to a set of picks.
 *
 * Rules implemented:
 * - Bench Boost active: no autosubs (all 15 already count), but the armband
 *   still passes to the vice-captain.
 * - For each starter (positions 1-11) whose live minutes are 0, look for the
 *   highest-priority bench player (positions 12 → 15 in order) who has played
 *   minutes > 0 and would leave the resulting XI in a legal formation
 *   (1 GK, 3-5 DEF, 2-5 MID, 1-3 FWD).
 * - The starting GK can only be replaced by the bench GK (position 12 in FPL).
 *
 * - A captain with 0 minutes hands the armband to a vice-captain who played.
 *   A substitute always counts once.
 *
 * Returns a new `FplEntryGameweekPicks` with positions and multipliers swapped
 * for any autosubs applied.
 */
export function applyAutosubs(
  picks: FplEntryGameweekPicks,
  liveData: FplLiveGameweek,
  bootstrap: FplBootstrapStatic
): FplEntryGameweekPicks {
  const liveMap = new Map(liveData.elements.map((e) => [e.id, e]));
  if (picks.active_chip === 'bboost') {
    const promoted = promoteViceCaptain(picks.picks, liveMap);
    return promoted === picks.picks ? picks : { ...picks, picks: promoted };
  }

  let workingPicks: FplEntryPick[] = promoteViceCaptain(
    picks.picks.map((p) => ({ ...p })),
    liveMap
  );
  const usedBench = new Set<number>();
  const ctx: AutosubContext = { liveMap, bootstrap, usedBench };

  const starters = [...workingPicks.filter((p) => p.position <= 11)].sort(
    (a, b) => a.position - b.position
  );

  for (const starter of starters) {
    if (hasPlayed(starter.element, liveMap)) continue;

    const chosen = findReplacement(workingPicks, starter, ctx);
    if (!chosen) continue;

    workingPicks = applySwap(workingPicks, starter, chosen);
    usedBench.add(chosen.element);
  }

  return { ...picks, picks: workingPicks };
}
