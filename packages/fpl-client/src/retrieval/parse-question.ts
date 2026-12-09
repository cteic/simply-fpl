import type { PlayerNameResolver, TeamNameResolver } from './entity-resolvers';
import { contentTerms, normalizeText } from './tokenize';
import { COHORT_KEYS, type CohortKey, type QuestionIntent, type ResolvedQuery } from './types';

/**
 * Turns a question into the slots the index is keyed on.
 *
 * Nothing here is semantic search. "Gameweek 12" has to select gameweek 12
 * exactly, and a player's name has to resolve to an element id, so both are
 * read as fields rather than matched as text.
 */

const MAX_GAMEWEEK = 38;

/** "2025 26", "2025 2026" or a lone "2025", after normalisation. */
const SEASON_OR_YEAR = /\b(?:19|20)\d{2}(?:\s(?:(?:19|20)\d{2}|\d{2})\b)?/g;

function uniqueNumbers(values: number[]): number[] {
  return [...new Set(values)].sort((a, b) => a - b);
}

/**
 * Pull gameweek numbers out of a question.
 *
 * A bare number only counts when the question says "gameweek" somewhere, so
 * "how did my 12 players do" does not silently become gameweek 12.
 */
export function parseGameweeks(question: string): number[] {
  return parseRequestedGameweeks(question).filter((value) => value >= 1 && value <= MAX_GAMEWEEK);
}

/**
 * Every gameweek number the question names, including ones out of range.
 *
 * "Gameweek 45" has to stay visible to the retriever: dropping it here would
 * leave a question about a gameweek that does not exist looking the same as a
 * question that named no gameweek at all.
 */
export function parseRequestedGameweeks(question: string): number[] {
  const normalized = normalizeText(question);
  const found: number[] = [];
  const marked = /\b(?:gw|gameweek|game week|week|matchweek|mw)\s*(\d{1,3})\b/g;
  let match = marked.exec(normalized);
  while (match !== null) {
    found.push(Number(match[1]));
    match = marked.exec(normalized);
  }
  if (found.length === 0 && /\b(?:gw|gameweek|game week|week|matchweek|mw)\b/.test(normalized)) {
    // A season such as "2025-26" normalises to "2025 26". Its trailing "26" is
    // a year, not a gameweek, so seasons and years are removed before the bare
    // fallback reads any number.
    const withoutSeasons = normalized.replace(SEASON_OR_YEAR, ' ');
    const bare = /\b(\d{1,3})\b/g;
    let loose = bare.exec(withoutSeasons);
    while (loose !== null) {
      found.push(Number(loose[1]));
      loose = bare.exec(withoutSeasons);
    }
  }
  return uniqueNumbers(found);
}

export function parseCohorts(question: string): CohortKey[] {
  const normalized = normalizeText(question);
  const found: CohortKey[] = [];
  // Longest label first: "top 100k" must not be read as "top 10k".
  if (/\btop\s*(?:100k|100 000|100000)\b/.test(normalized)) found.push('top_100k');
  if (/\btop\s*(?:10k|10 000|10000)\b/.test(normalized)) found.push('top_10k');
  if (/\btop\s*(?:1k|1 000|1000)\b/.test(normalized)) found.push('top_1k');
  if (/\blegendary\b/.test(normalized)) found.push('legendary');
  // Only explicit cohort words select the overall cohort. "the average manager
  // score" is the gameweek's own published figure, which is a different number
  // from the overall cohort's sampled mean, and the published one is the answer
  // to that question.
  if (/\boverall\b/.test(normalized)) {
    found.push('overall');
  }
  return [...new Set(found)].filter((key): key is CohortKey => COHORT_KEYS.includes(key));
}

interface IntentRule {
  intent: QuestionIntent;
  test: (normalized: string) => boolean;
}

const INTENT_RULES: readonly IntentRule[] = [
  {
    intent: 'gameweek-top-scorers',
    test: (q) =>
      /\b(top scorer|top scorers|highest scoring|highest scorer|best player|most points|top performer|highest points|best haul)\b/.test(
        q
      ),
  },
  {
    intent: 'cohort-average',
    test: (q) =>
      /\b(cohort|top 10k|top 1k|top 100k|legendary)\b/.test(q) &&
      /\b(average|mean|median|score|scored|rank|percentile)\b/.test(q),
  },
  {
    intent: 'gameweek-average',
    test: (q) => /\b(average|mean)\b/.test(q) && /\b(score|points|manager|gameweek|gw)\b/.test(q),
  },
  {
    intent: 'fixture-result',
    test: (q) =>
      /\b(beat|result|score line|scoreline|drew|lost to|play|played|plays|won|fixture|match|against|vs|v)\b/.test(
        q
      ),
  },
  { intent: 'player-ownership', test: (q) => /\b(owned|ownership|selected by|eo)\b/.test(q) },
  { intent: 'player-price', test: (q) => /\b(price|cost|value|how much)\b/.test(q) },
  {
    intent: 'player-season-points',
    test: (q) =>
      /\b(season|total|overall|altogether|in all)\b/.test(q) && /\b(point|points)\b/.test(q),
  },
  {
    intent: 'player-gameweek-points',
    test: (q) => /\b(point|points|score|scored|haul|return)\b/.test(q),
  },
];

export function parseIntents(question: string): QuestionIntent[] {
  const normalized = normalizeText(question);
  const found: QuestionIntent[] = [];
  for (const rule of INTENT_RULES) {
    if (rule.test(normalized)) found.push(rule.intent);
  }
  return found;
}

export interface QuestionParsers {
  players: PlayerNameResolver;
  teams: TeamNameResolver;
}

export function parseQuestion(question: string, parsers: QuestionParsers): ResolvedQuery {
  return {
    gameweeks: parseGameweeks(question),
    requestedGameweeks: parseRequestedGameweeks(question),
    playerIds: parsers.players.resolve(question, parsers.teams.nameWords),
    teamIds: parsers.teams.resolve(question),
    cohorts: parseCohorts(question),
    intents: parseIntents(question),
    terms: contentTerms(question),
  };
}
