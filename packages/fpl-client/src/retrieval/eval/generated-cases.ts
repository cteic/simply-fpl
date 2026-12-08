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

const FIXTURE_TEMPLATES: readonly ((home: string, away: string, gw: number) => string)[] = [
  (home, away, gw) => `What was the result of ${home} against ${away} in gameweek ${gw}?`,
  (home, away, gw) => `What was the ${home} result in gameweek ${gw}?`,
  (home, away, gw) => `How did ${home} play ${away} in GW${gw}?`,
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
export function buildGeneratedCases(
  index: SeasonIndex,
  options: GeneratedSetOptions = {}
): EvalCase[] {
  const random = createRandom(SEED);
  const cases: EvalCase[] = [];
  const artifact = index.raw;

  // Player in a gameweek, sampled across the whole performance table.
  const performances = artifact.performances.map(decodePerformance);
  const wantedPlayerGameweeks = options.playerGameweekCases ?? 250;
  const seenPlayerGameweek = new Set<string>();
  let attempts = 0;
  while (cases.length < wantedPlayerGameweeks && attempts < wantedPlayerGameweeks * 20) {
    attempts += 1;
    const perf = pick(performances, random);
    if (perf === undefined) break;
    const key = `${perf.playerId}:${perf.gameweek}`;
    if (seenPlayerGameweek.has(key)) continue;
    const player = index.player(perf.playerId);
    if (player === null) continue;
    // Skip names that more than one player answers to: the question is then
    // genuinely ambiguous and the gold chunk is not well defined.
    if (isAmbiguousName(index, player.webName)) continue;
    seenPlayerGameweek.add(key);
    const build = template(PLAYER_GAMEWEEK_TEMPLATES, random);
    cases.push({
      question: build(player.webName, perf.gameweek),
      goldChunkId: `player-gameweek:${player.id}:${perf.gameweek}`,
      expectedFact: `scored ${perf.points} ${perf.points === 1 ? 'point' : 'points'} in gameweek ${perf.gameweek}`,
      answerable: true,
      category: 'player-gameweek',
    });
  }

  // Every gameweek's top scorer and published average.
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
    const event = artifact.events.find((candidate) => candidate.gameweek === gameweek);
    if (event !== undefined) {
      cases.push({
        question: template(GAMEWEEK_AVERAGE_TEMPLATES, random)(gameweek),
        goldChunkId: `gameweek-summary:${gameweek}`,
        expectedFact: `average manager score was ${event.averageScore} points`,
        answerable: true,
        category: 'gameweek-average',
      });
    }
  }

  // Every captured cohort and gameweek pair.
  for (const score of artifact.cohortScores) {
    const label = COHORT_QUERY_LABELS[score.cohort] ?? score.cohort;
    cases.push({
      question: template(COHORT_TEMPLATES, random)(label, score.gameweek),
      goldChunkId: `cohort-gameweek:${score.cohort}:${score.gameweek}`,
      expectedFact: `averaged ${score.mean} points`,
      answerable: true,
      category: 'cohort-average',
    });
  }

  // Season totals for the players a question is most likely to be about.
  const ranked = [...artifact.players]
    .filter((player) => player.seasonPoints > 0 && !isAmbiguousName(index, player.webName))
    .sort((a, b) => b.seasonPoints - a.seasonPoints)
    .slice(0, options.playerSeasonCases ?? 120);
  for (const player of ranked) {
    cases.push({
      question: template(PLAYER_SEASON_TEMPLATES, random)(player.webName),
      goldChunkId: `player-season:${player.id}`,
      expectedFact: `totalled ${player.seasonPoints} points`,
      answerable: true,
      category: 'player-season',
    });
  }

  // Fixtures, sampled across the season.
  const fixtureSample = Math.min(options.fixtureCases ?? 100, artifact.fixtures.length);
  const seenFixtures = new Set<number>();
  let fixtureAttempts = 0;
  while (seenFixtures.size < fixtureSample && fixtureAttempts < fixtureSample * 20) {
    fixtureAttempts += 1;
    const fixture = pick(artifact.fixtures, random);
    if (fixture === undefined) break;
    if (seenFixtures.has(fixture.id)) continue;
    if (fixture.homeScore === null || fixture.awayScore === null) continue;
    seenFixtures.add(fixture.id);
    const home = index.teamName(fixture.homeTeamId);
    const away = index.teamName(fixture.awayTeamId);
    cases.push({
      question: template(FIXTURE_TEMPLATES, random)(home, away, fixture.gameweek),
      goldChunkId: `fixture:${fixture.id}`,
      expectedFact: `${home} ${fixture.homeScore}-${fixture.awayScore} ${away}`,
      answerable: true,
      category: 'fixture-result',
    });
  }

  return cases;
}

const ambiguousCache = new WeakMap<SeasonIndex, Set<string>>();

/** True when more than one player in the archive goes by this display name. */
function isAmbiguousName(index: SeasonIndex, webName: string): boolean {
  let ambiguous = ambiguousCache.get(index);
  if (ambiguous === undefined) {
    const counts = new Map<string, number>();
    for (const player of index.players()) {
      const key = player.webName.toLowerCase();
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    ambiguous = new Set(
      [...counts.entries()].filter(([, count]) => count > 1).map(([name]) => name)
    );
    ambiguousCache.set(index, ambiguous);
  }
  return ambiguous.has(webName.toLowerCase());
}
