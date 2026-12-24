import type {
  FplBootstrapStatic,
  FplFixture,
  FplLiveElement,
  FplLiveGameweek,
} from '@simplyfpl/types';

export interface BonusPrediction {
  bonus: number;
  provisional: boolean;
}

type BonusMap = Map<number, BonusPrediction>;

function groupElementsByFixture(liveData: FplLiveGameweek): Map<number, FplLiveElement[]> {
  const fixtureToElements = new Map<number, FplLiveElement[]>();
  for (const el of liveData.elements) {
    if (!el.explain || el.explain.length === 0) continue;
    const seen = new Set<number>();
    for (const explain of el.explain) {
      if (seen.has(explain.fixture)) continue;
      seen.add(explain.fixture);
      const arr = fixtureToElements.get(explain.fixture) ?? [];
      arr.push(el);
      fixtureToElements.set(explain.fixture, arr);
    }
  }
  return fixtureToElements;
}

function addBonus(result: BonusMap, elementId: number, prediction: BonusPrediction): void {
  const existing = result.get(elementId);
  if (!existing || existing.provisional === prediction.provisional) {
    const total = (existing?.bonus ?? 0) + prediction.bonus;
    result.set(elementId, { bonus: total, provisional: prediction.provisional });
    return;
  }
  // Double gameweek, one fixture confirmed and one not. Confirmed bonus is already in
  // `total_points`, so the entry carries only the provisional part still to be added.
  if (prediction.provisional) result.set(elementId, prediction);
}

function explainedBonus(el: FplLiveElement, fixtureId: number): number | null {
  const stat = el.explain
    .filter((e) => e.fixture === fixtureId)
    .flatMap((e) => e.stats)
    .find((s) => s.identifier === 'bonus');
  return stat ? stat.points : null;
}

/**
 * Official bonus for one fixture. `stats.bonus` is the gameweek total, so in a double
 * gameweek it cannot be used directly. Prefer the fixture's own `explain` line. Without one,
 * take the gameweek total less what the player's other fixtures explain.
 */
function officialBonusForFixture(el: FplLiveElement, fixtureId: number): number {
  const explained = explainedBonus(el, fixtureId);
  if (explained !== null) return explained;

  let elsewhere = 0;
  const seen = new Set<number>([fixtureId]);
  for (const explain of el.explain) {
    if (seen.has(explain.fixture)) continue;
    seen.add(explain.fixture);
    elsewhere += explainedBonus(el, explain.fixture) ?? 0;
  }
  return Math.max(0, el.stats.bonus - elsewhere);
}

function addFinishedBonus(result: BonusMap, els: FplLiveElement[], fixtureId: number): void {
  for (const el of els) {
    addBonus(result, el.id, { bonus: officialBonusForFixture(el, fixtureId), provisional: false });
  }
}

function addProvisionalOfficialBonus(
  result: BonusMap,
  els: FplLiveElement[],
  fixtureId: number
): void {
  for (const el of els) {
    const bonus = officialBonusForFixture(el, fixtureId);
    if (bonus <= 0) continue;
    addBonus(result, el.id, { bonus, provisional: true });
  }
}

interface FixtureBps {
  el: FplLiveElement;
  bps: number;
}

/**
 * BPS each player has earned in this fixture alone, read from the fixture's own stats.
 * Null when the fixture carries no BPS list, which is the case for slim fixtures.
 */
function bpsWithinFixture(fixture: FplFixture): Map<number, number> | null {
  const stat = fixture.stats?.find((s) => s.identifier === 'bps');
  if (!stat) return null;
  const entries = [...stat.h, ...stat.a];
  if (entries.length === 0) return null;
  return new Map(entries.map((entry) => [entry.element, entry.value]));
}

function bonusByBps(withBps: FixtureBps[]): Map<number, number> {
  // FPL ranks by position, not by distinct BPS value: a tie for first gives 3, 3, 1 and a tie
  // for second gives 3, 2, 2. A player's place is one more than the number ahead of them.
  const BONUS_BY_PLACE = [3, 2, 1];
  const tierBonus = new Map<number, number>();
  for (const { bps } of withBps) {
    if (tierBonus.has(bps)) continue;
    const ahead = withBps.filter((other) => other.bps > bps).length;
    tierBonus.set(bps, BONUS_BY_PLACE[ahead] ?? 0);
  }
  return tierBonus;
}

const PROJECTED_BONUS_MINUTE = 20;

function hasReachedBonusMinute(els: FplLiveElement[], fixtureId: number): boolean {
  // A player's gameweek total can include minutes from another match. A match
  // has reached the threshold once any player has logged 20 minutes in it.
  return els.some((el) =>
    el.explain.some(
      (explanation) =>
        explanation.fixture === fixtureId &&
        explanation.stats.some(
          ({ identifier, value }) =>
            identifier === 'minutes' && Number.isFinite(value) && value >= PROJECTED_BONUS_MINUTE
        )
    )
  );
}

function addPredictedBonus(result: BonusMap, els: FplLiveElement[], fixture: FplFixture): void {
  // `stats.bps` is the gameweek total. In a double gameweek it still holds the BPS from a
  // player's other match, so rank on the fixture's own BPS whenever the fixture carries it.
  const withinFixture = bpsWithinFixture(fixture);
  const withBps = els
    .map((el) => ({ el, bps: withinFixture ? (withinFixture.get(el.id) ?? 0) : el.stats.bps }))
    .filter((e) => e.bps > 0)
    .sort((a, b) => b.bps - a.bps);
  if (withBps.length === 0) return;

  const tierBonus = bonusByBps(withBps);

  for (const { el, bps } of withBps) {
    const bonus = tierBonus.get(bps) ?? 0;
    if (bonus === 0) continue;
    addBonus(result, el.id, { bonus, provisional: true });
  }
}

/**
 * Predict bonus points per element from current BPS values.
 *
 * For in-play fixtures, wait for fixture-specific evidence of 20 minutes
 * before projecting bonus. The top BPS places get 3 / 2 / 1 predicted points,
 * with tied players sharing the same tier. The ranking uses the BPS earned in
 * that fixture when `fixture.stats` carries it, and the gameweek total otherwise.
 *
 * For finished fixtures the official `stats.bonus` is returned with
 * `provisional: false` so callers can avoid double-counting (the official
 * bonus is already included in `stats.total_points` once FPL finalises it).
 */
export function predictBonusPoints(
  liveData: FplLiveGameweek,
  fixtures: FplFixture[],
  _bootstrap: FplBootstrapStatic
): Map<number, BonusPrediction> {
  const result = new Map<number, BonusPrediction>();
  const fixturesById = new Map(fixtures.map((f) => [f.id, f]));

  for (const [fixtureId, els] of groupElementsByFixture(liveData)) {
    const fixture = fixturesById.get(fixtureId);
    if (!fixture) continue;

    if (fixture.finished) {
      addFinishedBonus(result, els, fixtureId);
    } else if (fixture.finished_provisional === true) {
      addProvisionalOfficialBonus(result, els, fixtureId);
    } else if (fixture.started !== false && hasReachedBonusMinute(els, fixtureId)) {
      addPredictedBonus(result, els, fixture);
    }
  }

  return result;
}
