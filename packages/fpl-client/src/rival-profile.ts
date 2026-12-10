import type {
  CaptainCall,
  FplBootstrapStatic,
  FplEntryChipPlay,
  FplEntryHistoryRow,
  FplEntryPick,
  FplFixture,
  FplPlayer,
  RivalCaptainCount,
  RivalProfile,
  RivalSeasonData,
} from '@simplyfpl/types';

/** At or above this loyalty the rule predicts the most-owned player (RFC 008 section 5.2). */
export const CAPTAIN_LOYALTY_THRESHOLD = 0.6;

const STARTING_XI_SIZE = 11;
const FAVOURITE_CAPTAIN_COUNT = 3;
const MAX_FREE_TRANSFERS = 5;
const MIN_FIT_CHANCE = 75;
const MS_PER_HOUR = 3_600_000;
const FREE_HIT = 'freehit';
const WILDCARD = 'wildcard';
const FALLBACK_CHIPS: readonly string[] = [WILDCARD, FREE_HIT, 'bboost', '3xc'];

export interface BuildRivalProfileOptions {
  /**
   * The user's own gameweek rows. Needed for `hitsWhenBehind`, which stays null
   * without them.
   */
  userHistory?: readonly FplEntryHistoryRow[];
}

/** What is known about the field for the gameweek being predicted. */
export interface CaptainField {
  bootstrap: FplBootstrapStatic;
  /**
   * Fixtures for the gameweek being predicted. A player whose team is in none
   * of them is skipped. Left out, every player counts as having a fixture.
   */
  fixtures?: readonly FplFixture[];
}

function indexPlayers(bootstrap: FplBootstrapStatic): Map<number, FplPlayer> {
  return new Map(bootstrap.elements.map((player) => [player.id, player]));
}

function ownershipOf(player: FplPlayer | undefined): number {
  if (!player) return 0;
  const ownership = Number(player.selected_by_percent);
  return Number.isFinite(ownership) ? ownership : 0;
}

function expectedPointsOf(player: FplPlayer): number {
  const expected = Number(player.ep_next ?? 0);
  return Number.isFinite(expected) ? expected : 0;
}

function isFlagged(player: FplPlayer): boolean {
  if (player.status !== undefined && player.status !== 'a') return true;
  const chance = player.chance_of_playing_next_round;
  return chance !== null && chance < 100;
}

function isFit(player: FplPlayer): boolean {
  const chance = player.chance_of_playing_next_round;
  if (chance !== null) return chance >= MIN_FIT_CHANCE;
  return player.status === undefined || player.status === 'a' || player.status === 'd';
}

function startersOf(picks: readonly FplEntryPick[]): FplEntryPick[] {
  return picks.filter((pick) => pick.position <= STARTING_XI_SIZE);
}

function captainOf(picks: readonly FplEntryPick[]): number | null {
  return picks.find((pick) => pick.is_captain)?.element ?? null;
}

function sortedEvents(data: RivalSeasonData): number[] {
  return Object.keys(data.picksByEvent)
    .map(Number)
    .filter((event) => Number.isFinite(event))
    .sort((a, b) => a - b);
}

function median(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const upper = sorted[mid];
  if (upper === undefined) return null;
  if (sorted.length % 2 === 1) return upper;
  const lower = sorted[mid - 1];
  return lower === undefined ? upper : (lower + upper) / 2;
}

function share(count: number, total: number): number {
  return total === 0 ? 0 : count / total;
}

/**
 * The 15 players the manager holds going into the next gameweek. A Free Hit
 * squad lasts one gameweek, so the squad from before the chip is returned when
 * the latest gameweek was a Free Hit.
 */
export function currentSquad(data: RivalSeasonData): FplEntryPick[] {
  const events = sortedEvents(data).reverse();
  for (const event of events) {
    const gameweek = data.picksByEvent[event];
    if (gameweek && gameweek.active_chip !== FREE_HIT) return gameweek.picks;
  }
  const latest = events[0];
  return latest === undefined ? [] : (data.picksByEvent[latest]?.picks ?? []);
}

interface CaptainHabits {
  captainLoyalty: number;
  favouriteCaptains: RivalCaptainCount[];
  lastCaptain: number | null;
  templateScore: number;
}

function buildCaptainHabits(
  data: RivalSeasonData,
  players: ReadonlyMap<number, FplPlayer>
): CaptainHabits {
  const captainCounts = new Map<number, number>();
  const xiOwnershipMeans: number[] = [];
  let weeksWithCaptain = 0;
  let loyalWeeks = 0;
  let lastCaptain: number | null = null;

  for (const event of sortedEvents(data)) {
    const gameweek = data.picksByEvent[event];
    if (!gameweek) continue;
    const xiOwnership = startersOf(gameweek.picks).map((pick) =>
      ownershipOf(players.get(pick.element))
    );
    if (xiOwnership.length > 0) {
      xiOwnershipMeans.push(
        xiOwnership.reduce((sum, value) => sum + value, 0) / xiOwnership.length
      );
    }

    const captain = captainOf(gameweek.picks);
    if (captain === null) continue;
    weeksWithCaptain += 1;
    lastCaptain = captain;
    captainCounts.set(captain, (captainCounts.get(captain) ?? 0) + 1);
    if (ownershipOf(players.get(captain)) >= Math.max(...xiOwnership)) loyalWeeks += 1;
  }

  const favouriteCaptains = [...captainCounts.entries()]
    .map(([element, count]) => ({ element, count }))
    .sort((a, b) => b.count - a.count || a.element - b.element)
    .slice(0, FAVOURITE_CAPTAIN_COUNT);

  return {
    captainLoyalty: share(loyalWeeks, weeksWithCaptain),
    favouriteCaptains,
    lastCaptain,
    templateScore: share(
      xiOwnershipMeans.reduce((sum, value) => sum + value, 0),
      xiOwnershipMeans.length
    ),
  };
}

function computeHitsWhenBehind(
  rows: readonly FplEntryHistoryRow[],
  userHistory: readonly FplEntryHistoryRow[] | undefined
): number | null {
  if (!userHistory) return null;
  const rivalTotals = new Map(rows.map((row) => [row.event, row.total_points]));
  const userTotals = new Map(userHistory.map((row) => [row.event, row.total_points]));

  let behindWeeks = 0;
  let hitsWhileBehind = 0;
  for (const row of rows) {
    const rivalBefore = rivalTotals.get(row.event - 1);
    const userBefore = userTotals.get(row.event - 1);
    if (rivalBefore === undefined || userBefore === undefined) continue;
    if (rivalBefore >= userBefore) continue;
    behindWeeks += 1;
    if (row.event_transfers_cost > 0) hitsWhileBehind += 1;
  }
  return behindWeeks === 0 ? null : hitsWhileBehind / behindWeeks;
}

function computeChipsLeft(
  chips: readonly FplEntryChipPlay[],
  bootstrap: FplBootstrapStatic,
  nextEvent: number
): string[] {
  if (!bootstrap.chips) {
    const played = new Set(chips.map((chip) => chip.name));
    return FALLBACK_CHIPS.filter((name) => !played.has(name));
  }
  return bootstrap.chips
    .filter((chip) => chip.start_event <= nextEvent && nextEvent <= chip.stop_event)
    .filter((chip) => {
      const playedInWindow = chips.filter(
        (play) =>
          play.name === chip.name && play.event >= chip.start_event && play.event <= chip.stop_event
      ).length;
      return playedInWindow < chip.number;
    })
    .map((chip) => chip.name);
}

function computeTransferTiming(
  data: RivalSeasonData,
  bootstrap: FplBootstrapStatic
): number | null {
  const deadlines = new Map(
    bootstrap.events.map((event) => [event.id, Date.parse(event.deadline_time)])
  );
  const hoursBefore: number[] = [];
  for (const transfer of data.transfers) {
    const deadline = deadlines.get(transfer.event);
    const madeAt = Date.parse(transfer.time);
    if (deadline === undefined || !Number.isFinite(deadline) || !Number.isFinite(madeAt)) continue;
    hoursBefore.push((deadline - madeAt) / MS_PER_HOUR);
  }
  return median(hoursBefore);
}

/**
 * Replays the season's transfer counts under the banking rules: one new free
 * transfer a week, at most five banked, and a Wildcard or Free Hit week leaves
 * the bank untouched. FPL does not publish this number for another manager.
 */
function estimateFreeTransfers(
  rows: readonly FplEntryHistoryRow[],
  chips: readonly FplEntryChipPlay[]
): number {
  const unlimitedWeeks = new Set(
    chips
      .filter((chip) => chip.name === WILDCARD || chip.name === FREE_HIT)
      .map((chip) => chip.event)
  );
  let freeTransfers = 1;
  // The first row is the manager's opening squad, which costs no transfers.
  for (const row of rows.slice(1)) {
    if (unlimitedWeeks.has(row.event)) continue;
    const unused = Math.max(0, freeTransfers - row.event_transfers);
    freeTransfers = Math.min(MAX_FREE_TRANSFERS, unused + 1);
  }
  return freeTransfers;
}

/**
 * Profile a rival from their season so far (RFC 008 section 5.1). Pure: the
 * caller fetches the data. Ownership comes from `bootstrap`, so pass the
 * bootstrap as it stands when the profile is built.
 */
export function buildRivalProfile(
  data: RivalSeasonData,
  bootstrap: FplBootstrapStatic,
  options: BuildRivalProfileOptions = {}
): RivalProfile {
  const players = indexPlayers(bootstrap);
  const rows = [...data.history.current].sort((a, b) => a.event - b.event);
  const chips = data.history.chips;
  const nextEvent = (rows.at(-1)?.event ?? 0) + 1;

  const flaggedStarters = startersOf(currentSquad(data))
    .map((pick) => players.get(pick.element))
    .filter((player) => player !== undefined)
    .filter(isFlagged)
    .map((player) => player.id);

  return {
    entryId: data.entryId,
    gameweeksPlayed: rows.length,
    ...buildCaptainHabits(data, players),
    hitRate: share(rows.filter((row) => row.event_transfers_cost > 0).length, rows.length),
    hitsWhenBehind: computeHitsWhenBehind(rows, options.userHistory),
    chipsUsed: [...chips].sort((a, b) => a.event - b.event),
    chipsLeft: computeChipsLeft(chips, bootstrap, nextEvent),
    setAndForget: share(rows.filter((row) => row.event_transfers === 0).length, rows.length),
    transferTiming: computeTransferTiming(data, bootstrap),
    flaggedStarters,
    freeTransfersEstimate: estimateFreeTransfers(rows, chips),
  };
}

function teamsWithFixture(fixtures: readonly FplFixture[] | undefined): Set<number> | null {
  if (!fixtures) return null;
  return new Set(fixtures.flatMap((fixture) => [fixture.team_h, fixture.team_a]));
}

function pickBest(
  candidates: readonly FplPlayer[],
  score: (player: FplPlayer) => number
): FplPlayer | undefined {
  return [...candidates].sort(
    (a, b) => score(b) - score(a) || ownershipOf(b) - ownershipOf(a) || a.id - b.id
  )[0];
}

/**
 * Predict a rival's next captain (RFC 008 section 5.2). A loyal manager gets
 * the highest-owned eligible player in their squad. Anyone else gets last
 * week's captain when still eligible, else the squad's highest `ep_next`.
 * Eligible means in `squad`, fit, and with a fixture.
 *
 * @param squad Element ids the rival is expected to hold. See `currentSquad`.
 */
export function predictCaptain(
  profile: RivalProfile,
  squad: readonly number[],
  field: CaptainField
): CaptainCall {
  const players = indexPlayers(field.bootstrap);
  const playing = teamsWithFixture(field.fixtures);
  const eligible = squad
    .map((element) => players.get(element))
    .filter((player) => player !== undefined)
    .filter((player) => isFit(player) && (playing === null || playing.has(player.team)));

  const isLoyal = profile.captainLoyalty >= CAPTAIN_LOYALTY_THRESHOLD;
  const confidence = isLoyal ? 'likely' : 'hard-to-call';

  if (isLoyal) {
    const mostOwned = pickBest(eligible, ownershipOf);
    return mostOwned
      ? { element: mostOwned.id, reason: 'loyal-most-owned', confidence }
      : { element: null, reason: null, confidence };
  }

  if (eligible.some((player) => player.id === profile.lastCaptain)) {
    return { element: profile.lastCaptain, reason: 'repeat-last', confidence };
  }

  const bestExpected = pickBest(eligible, expectedPointsOf);
  return bestExpected
    ? { element: bestExpected.id, reason: 'highest-expected', confidence }
    : { element: null, reason: null, confidence };
}
