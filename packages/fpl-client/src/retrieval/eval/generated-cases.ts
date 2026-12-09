import { PlayerNameResolver } from '../entity-resolvers';
import { decodePerformance } from '../season-index';
import type { SeasonIndex } from '../season-index';
import type { EvalCase } from './cases';

/**
 * A held-out eval set sampled from the archive.
 *
 * The hand-written cases in `cases.ts` were used while tuning the retriever, so
 * they measure the retriever against the questions it was shaped around. These
 * are drawn from the data by a seeded sample instead, across hundreds of
 * players, gameweeks and clubs that were never looked at, and the expected
 * answer is read out of the same row the gold chunk is built from. That makes
 * the set correct by construction and far harder to flatter.
 *
 * Seeded, so the set is identical on every run and a score moving means the
 * retriever changed.
 */

const SEED = 20_252_026;

/** mulberry32: small, fast, and good enough for picking sample rows. */
function createRandom(seed: number): () => number {
  let state = seed;
  return function random(): number {
    state = (state + 0x6d2b79f5) | 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pick<T>(items: readonly T[], random: () => number): T | undefined {
  if (items.length === 0) return undefined;
  return items[Math.floor(random() * items.length)];
}

export interface GeneratedSetOptions {
  playerGameweekCases?: number;
  playerSeasonCases?: number;
  fixtureCases?: number;
}

const PLAYER_GAMEWEEK_TEMPLATES: readonly ((name: string, gw: number) => string)[] = [
  (name, gw) => `How many points did ${name} score in gameweek ${gw}?`,
  (name, gw) => `What did ${name} get in GW${gw}?`,
  (name, gw) => `${name} gameweek ${gw} points`,
  (name, gw) => `How did ${name} do in gameweek ${gw}?`,
  (name, gw) => `What was ${name}'s haul in GW${gw}?`,
  (name, gw) => `Did ${name} return in gameweek ${gw}?`,
];

const TOP_SCORER_TEMPLATES: readonly ((gw: number) => string)[] = [
  (gw) => `Who was the top scorer in gameweek ${gw}?`,
  (gw) => `Which player scored the most points in GW${gw}?`,
  (gw) => `Highest scoring player in gameweek ${gw}?`,
  (gw) => `What was the best haul in gameweek ${gw}?`,
];

const GAMEWEEK_AVERAGE_TEMPLATES: readonly ((gw: number) => string)[] = [
  (gw) => `What was the average manager score in gameweek ${gw}?`,
  (gw) => `What was the average score in GW${gw}?`,
  (gw) => `How many points did the average manager get in gameweek ${gw}?`,
];

const COHORT_TEMPLATES: readonly ((label: string, gw: number) => string)[] = [
  (label, gw) => `What did the ${label} cohort average in gameweek ${gw}?`,
  (label, gw) => `What was the ${label} cohort's average score in GW${gw}?`,
  (label, gw) => `How did the ${label} cohort score in gameweek ${gw}?`,
];

const COHORT_QUERY_LABELS: Readonly<Record<string, string>> = {
  overall: 'overall',
  top_100k: 'top 100k',
  top_10k: 'top 10k',
  top_1k: 'top 1k',
  legendary: 'legendary',
};

const PLAYER_SEASON_TEMPLATES: readonly ((name: string) => string)[] = [
  (name) => `How many points did ${name} score all season?`,
  (name) => `What was ${name}'s season total?`,
  (name) => `${name} total points for the season`,
];

/**
 * Templates naming both clubs, used when the home club played twice.
 *
 * A double gameweek makes "What was the Leeds result in gameweek 33?" have two
 * correct answers and one gold chunk, so the eval would mark a valid retrieval
 * wrong. Naming both clubs keeps the question matched to its single answer.
 */
const FIXTURE_TEMPLATES_BOTH_CLUBS: readonly ((
  home: string,
  away: string,
  gw: number
) => string)[] = [
  (home, away, gw) => `What was the result of ${home} against ${away} in gameweek ${gw}?`,
  (home, away, gw) => `How did ${home} play ${away} in GW${gw}?`,
];

const FIXTURE_TEMPLATES: readonly ((home: string, away: string, gw: number) => string)[] = [
  ...FIXTURE_TEMPLATES_BOTH_CLUBS,
  (home, away, gw) => `What was the ${home} result in gameweek ${gw}?`,
];

function template<T extends readonly unknown[]>(items: T, random: () => number): T[number] {
  return items[Math.floor(random() * items.length)];
}

/**
 * Build the held-out set.
 *
 * Takes the index rather than the generated artifact so a test can run it over
 * a fixture.
 */
interface Builder {
  index: SeasonIndex;
  random: () => number;
}

/** Player-in-a-gameweek cases, sampled across the whole performance table. */
function playerGameweekCases({ index, random }: Builder, wanted: number): EvalCase[] {
  const performances = index.raw.performances.map(decodePerformance);
  const cases: EvalCase[] = [];
  const seen = new Set<string>();
  for (let attempt = 0; attempt < wanted * 20 && cases.length < wanted; attempt += 1) {
    const perf = pick(performances, random);
    if (perf === undefined) break;
    const key = `${perf.playerId}:${perf.gameweek}`;
    if (seen.has(key)) continue;
    const player = index.player(perf.playerId);
    // Skip names more than one player answers to: the question is then
    // genuinely ambiguous and the gold chunk is not well defined.
    if (player === null || isAmbiguousName(index, player.webName)) continue;
    seen.add(key);
    cases.push({
      question: template(PLAYER_GAMEWEEK_TEMPLATES, random)(player.webName, perf.gameweek),
      goldChunkId: `player-gameweek:${player.id}:${perf.gameweek}`,
      expectedFact: `scored ${perf.points} ${perf.points === 1 ? 'point' : 'points'} in gameweek ${perf.gameweek}`,
      answerable: true,
      category: 'player-gameweek',
    });
  }
  return cases;
}

/** Every gameweek's top scorer and published average. */
function gameweekCases({ index, random }: Builder): EvalCase[] {
  const cases: EvalCase[] = [];
  for (const gameweek of index.gameweeks) {
    const top = index.gameweekTopScorersChunk(gameweek);
    if (top !== null) {
      cases.push({
        question: template(TOP_SCORER_TEMPLATES, random)(gameweek),
        goldChunkId: top.id,
        expectedFact: top.metadata.playerName,
        answerable: true,
        category: 'gameweek-top-scorer',
      });
    }
    const event = index.raw.events.find((candidate) => candidate.gameweek === gameweek);
    if (event === undefined) continue;
    cases.push({
      question: template(GAMEWEEK_AVERAGE_TEMPLATES, random)(gameweek),
      goldChunkId: `gameweek-summary:${gameweek}`,
      expectedFact: `average manager score was ${event.averageScore} points`,
      answerable: true,
      category: 'gameweek-average',
    });
  }
  return cases;
}

/** Every captured cohort and gameweek pair. */
function cohortCases({ index, random }: Builder): EvalCase[] {
  return index.raw.cohortScores.map((score) => ({
    question: template(COHORT_TEMPLATES, random)(
      COHORT_QUERY_LABELS[score.cohort] ?? score.cohort,
      score.gameweek
    ),
    goldChunkId: `cohort-gameweek:${score.cohort}:${score.gameweek}`,
    expectedFact: `averaged ${score.mean} points`,
    answerable: true,
    category: 'cohort-average',
  }));
}

/** Season totals for the players a question is most likely to be about. */
function playerSeasonCases({ index, random }: Builder, wanted: number): EvalCase[] {
  return [...index.raw.players]
    .filter((player) => player.seasonPoints > 0 && !isAmbiguousName(index, player.webName))
    .sort((a, b) => b.seasonPoints - a.seasonPoints)
    .slice(0, wanted)
    .map((player) => ({
      question: template(PLAYER_SEASON_TEMPLATES, random)(player.webName),
      goldChunkId: `player-season:${player.id}`,
      expectedFact: `totalled ${player.seasonPoints} points`,
      answerable: true,
      category: 'player-season',
    }));
}

/** Fixtures, sampled across the season. */
function fixtureCases({ index, random }: Builder, wanted: number): EvalCase[] {
  const target = Math.min(wanted, index.raw.fixtures.length);
  const cases: EvalCase[] = [];
  const seen = new Set<number>();
  for (let attempt = 0; attempt < target * 20 && seen.size < target; attempt += 1) {
    const fixture = pick(index.raw.fixtures, random);
    if (fixture === undefined) break;
    if (seen.has(fixture.id) || fixture.homeScore === null || fixture.awayScore === null) continue;
    seen.add(fixture.id);
    const home = index.teamName(fixture.homeTeamId);
    const away = index.teamName(fixture.awayTeamId);
    // A club with more than one fixture this gameweek must have its opponent
    // named, or the question has two right answers and one gold chunk.
    const clubFixtures = index.raw.fixtures.filter(
      (candidate) =>
        candidate.gameweek === fixture.gameweek &&
        (candidate.homeTeamId === fixture.homeTeamId || candidate.awayTeamId === fixture.homeTeamId)
    ).length;
    const templates = clubFixtures > 1 ? FIXTURE_TEMPLATES_BOTH_CLUBS : FIXTURE_TEMPLATES;
    cases.push({
      question: template(templates, random)(home, away, fixture.gameweek),
      goldChunkId: `fixture:${fixture.id}`,
      expectedFact: `${home} ${fixture.homeScore}-${fixture.awayScore} ${away}`,
      answerable: true,
      category: 'fixture-result',
    });
  }
  return cases;
}

/**
 * Build the held-out set.
 *
 * Takes the index rather than the generated artifact so a test can run it over
 * a fixture. The builders share one seeded generator and run in a fixed order,
 * so the whole set is reproducible.
 */
export function buildGeneratedCases(
  index: SeasonIndex,
  options: GeneratedSetOptions = {}
): EvalCase[] {
  const builder: Builder = { index, random: createRandom(SEED) };
  return [
    ...playerGameweekCases(builder, options.playerGameweekCases ?? 250),
    ...gameweekCases(builder),
    ...cohortCases(builder),
    ...playerSeasonCases(builder, options.playerSeasonCases ?? 120),
    ...fixtureCases(builder, options.fixtureCases ?? 100),
  ];
}

const ambiguousCache = new WeakMap<SeasonIndex, Set<string>>();

/**
 * True when a display name does not identify one player to the resolver.
 *
 * Counting display names alone was not enough: the resolver also registers
 * surnames, so "Diarra" is a unique web name and still resolves to two
 * players. Asking the eval to prefer one of them penalises a question that
 * genuinely does not say which.
 */
function isAmbiguousName(index: SeasonIndex, webName: string): boolean {
  let ambiguous = ambiguousCache.get(index);
  if (ambiguous === undefined) {
    const resolver = new PlayerNameResolver(index);
    ambiguous = new Set<string>();
    for (const player of index.players()) {
      if (resolver.resolve(player.webName).length > 1) {
        ambiguous.add(player.webName.toLowerCase());
      }
    }
    ambiguousCache.set(index, ambiguous);
  }
  return ambiguous.has(webName.toLowerCase());
}
